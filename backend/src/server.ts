import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type FastifyReply, type preHandlerHookHandler } from 'fastify';
import { Pool } from 'pg';
import { z } from 'zod';
import type { AppConfig } from './config.js';
import { fastifyServerOptions } from './config.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { createSessionToken, hashSessionToken, sessionExpiry } from './sessions.js';

interface AuthContext {
  userId: string;
  email: string;
  tokenHash: string;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth: AuthContext | null;
  }
}

const errorCodeSchema = z.enum([
  'invalid_request',
  'request_too_large',
  'unsupported_media_type',
  'rate_limited',
  'unauthorized',
  'registration_closed',
  'email_unavailable',
  'provider_not_configured',
  'provider_error',
  'provider_unavailable',
  'invalid_provider_response',
  'https_required',
  'service_unavailable',
  'not_found',
  'internal_error',
]);
const errorSchema = z.object({ error: errorCodeSchema }).strict();
const userSchema = z.object({ id: z.string().uuid(), email: z.string().email().max(254) }).strict();
const authResponseSchema = z.object({
  tokenType: z.literal('Bearer'),
  accessToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  expiresAt: z.string().datetime(),
  user: userSchema,
}).strict();
const chatRequestSchema = z.object({
  model: z.string().trim().min(1).max(120),
  messages: z.array(z.object({
    role: z.enum(['system', 'user', 'assistant']),
    content: z.string().min(1).max(30_000),
  }).strict()).min(1).max(80),
}).strict();
const providerResponseSchema = z.object({
  id: z.string().min(1).max(200),
  object: z.literal('chat.completion'),
  created: z.number().int().nonnegative(),
  model: z.string().min(1).max(120),
  choices: z.array(z.object({
    index: z.number().int().nonnegative(),
    message: z.object({
      role: z.literal('assistant'),
      content: z.string().max(1_000_000).nullable(),
      refusal: z.string().max(100_000).nullable().optional(),
    }).strict(),
    finish_reason: z.string().max(100).nullable(),
  }).strict()).min(1).max(16),
  system_fingerprint: z.string().max(200).nullable().optional(),
  service_tier: z.string().max(100).nullable().optional(),
  usage: z.object({
    prompt_tokens: z.number().int().nonnegative(),
    completion_tokens: z.number().int().nonnegative(),
    total_tokens: z.number().int().nonnegative(),
    prompt_tokens_details: z.object({
      cached_tokens: z.number().int().nonnegative().optional(),
      audio_tokens: z.number().int().nonnegative().optional(),
    }).strict().optional(),
    completion_tokens_details: z.object({
      reasoning_tokens: z.number().int().nonnegative().optional(),
      audio_tokens: z.number().int().nonnegative().optional(),
      accepted_prediction_tokens: z.number().int().nonnegative().optional(),
      rejected_prediction_tokens: z.number().int().nonnegative().optional(),
    }).strict().optional(),
  }).strict().optional(),
}).strict();

type SessionUser = z.infer<typeof userSchema>;
type CreateApiOptions = {
  pool?: Pool;
  fetchImpl?: typeof fetch;
  logger?: boolean;
};

function sendError(reply: FastifyReply, status: number, error: z.infer<typeof errorCodeSchema>) {
  return reply.code(status).send(errorSchema.parse({ error }));
}

function pgCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) return undefined;
  return String((error as { code: unknown }).code);
}

function isValidPasswordBytes(password: string): boolean {
  return Buffer.byteLength(password, 'utf8') <= 1024;
}

async function readProviderJson(response: Response): Promise<unknown> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error('Provider response body is empty');
  const chunks: Uint8Array[] = [];
  let bytesRead = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      if (bytesRead > 2_500_000) throw new Error('Provider response exceeds the configured limit');
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  return JSON.parse(new TextDecoder().decode(Buffer.concat(chunks)));
}

export async function createApi(config: AppConfig, options: CreateApiOptions = {}): Promise<FastifyInstance> {
  const ownsPool = !options.pool;
  const pool = options.pool ?? new Pool({ connectionString: config.databaseUrl });
  const serverOptions = fastifyServerOptions(config);
  if (options.logger !== undefined) serverOptions.logger = options.logger;
  const app = Fastify(serverOptions);
  const providerFetch = options.fetchImpl ?? fetch;

  app.decorateRequest('auth', null);
  if (ownsPool) app.addHook('onClose', async () => pool.end());
  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-request-id', request.id);
    return payload;
  });
  app.addHook('onRequest', async (request, reply) => {
    if (config.nodeEnv === 'production' && request.protocol !== 'https') {
      return sendError(reply, 426, 'https_required');
    }
  });

  await app.register(cors, {
    origin: config.corsOrigins.length > 0 ? config.corsOrigins : false,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['authorization', 'content-type'],
    credentials: false,
    strictPreflight: true,
  });
  await app.register(rateLimit, {
    max: config.requestLimit,
    timeWindow: '1 minute',
    errorResponseBuilder: () => ({ statusCode: 429, ...errorSchema.parse({ error: 'rate_limited' }) }),
  });

  const authenticate: preHandlerHookHandler = async (request, reply) => {
    const authorization = request.headers.authorization;
    const match = typeof authorization === 'string' ? /^Bearer ([A-Za-z0-9_-]{43})$/.exec(authorization) : null;
    if (!match) {
      request.log.warn({ event: 'auth.session.rejected', requestId: request.id }, 'Authentication rejected');
      sendError(reply, 401, 'unauthorized');
      return;
    }

    const tokenHash = hashSessionToken(match[1]);
    try {
      const result = await pool.query<{ id: string; email: string }>(
        `SELECT u.id, u.email
           FROM app_sessions s
           JOIN app_users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.revoked_at IS NULL AND s.expires_at > now()`,
        [tokenHash],
      );
      const user = result.rows[0];
      if (!user) {
        request.log.warn({ event: 'auth.session.rejected', requestId: request.id }, 'Authentication rejected');
        sendError(reply, 401, 'unauthorized');
        return;
      }
      request.auth = { userId: user.id, email: user.email, tokenHash };
    } catch (error) {
      request.log.error({ event: 'auth.session.lookup_failed', requestId: request.id }, 'Session lookup failed');
      sendError(reply, 503, 'service_unavailable');
    }
  };

  app.get('/health', async () => ({ status: 'ok', service: 'YOUSIVAR–Ω API' }));
  app.get('/ready', async (_request, reply) => {
    try {
      await pool.query('SELECT 1');
      return reply.send({ status: 'ready' });
    } catch (error) {
      app.log.error({ event: 'database.readiness_failed' }, 'Readiness check failed');
      return sendError(reply, 503, 'service_unavailable');
    }
  });

  app.post('/api/v1/auth/register', {
    config: { rateLimit: { max: config.authLimit, timeWindow: config.authWindowMs } },
  }, async (request, reply) => {
    if (!config.featureFlags.registrationEnabled) return sendError(reply, 403, 'registration_closed');
    const parsed = z.object({
      email: z.string().email().max(254),
      password: z.string().min(12).max(128).refine(isValidPasswordBytes),
    }).strict().safeParse(request.body);
    if (!parsed.success) return sendError(reply, 400, 'invalid_request');

    const email = parsed.data.email.toLowerCase();
    const passwordHash = await hashPassword(parsed.data.password);
    const token = createSessionToken();
    const tokenHash = hashSessionToken(token);
    const expiresAt = sessionExpiry();
    const client = await pool.connect();
    let user!: SessionUser;
    try {
      await client.query('BEGIN');
      const inserted = await client.query<{ id: string; email: string }>(
        'INSERT INTO app_users (email, password_hash) VALUES ($1, $2) RETURNING id, email',
        [email, passwordHash],
      );
      user = userSchema.parse(inserted.rows[0]);
      await client.query(
        'INSERT INTO app_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
        [tokenHash, user.id, expiresAt],
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      if (pgCode(error) === '23505') return sendError(reply, 409, 'email_unavailable');
      throw error;
    } finally {
      client.release();
    }

    request.log.info({ event: 'auth.register.succeeded', userId: user.id, requestId: request.id }, 'Account created');
    return reply.code(201).send(authResponseSchema.parse({
      tokenType: 'Bearer', accessToken: token, expiresAt: expiresAt.toISOString(), user,
    }));
  });

  app.post('/api/v1/auth/login', {
    config: { rateLimit: { max: config.authLimit, timeWindow: config.authWindowMs } },
  }, async (request, reply) => {
    const parsed = z.object({
      email: z.string().email().max(254),
      password: z.string().min(1).max(128).refine(isValidPasswordBytes),
    }).strict().safeParse(request.body);
    if (!parsed.success) return sendError(reply, 400, 'invalid_request');

    const result = await pool.query<{ id: string; email: string; password_hash: string }>(
      'SELECT id, email, password_hash FROM app_users WHERE email = $1',
      [parsed.data.email.toLowerCase()],
    );
    const row = result.rows[0];
    const passwordMatches = row
      ? await verifyPassword(parsed.data.password, row.password_hash)
      : (await hashPassword(parsed.data.password), false);
    if (!row || !passwordMatches) {
      request.log.warn({ event: 'auth.login.failed', requestId: request.id }, 'Login rejected');
      return sendError(reply, 401, 'unauthorized');
    }

    const token = createSessionToken();
    const expiresAt = sessionExpiry();
    await pool.query(
      'INSERT INTO app_sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
      [hashSessionToken(token), row.id, expiresAt],
    );
    const user = userSchema.parse({ id: row.id, email: row.email });
    request.log.info({ event: 'auth.login.succeeded', userId: user.id, requestId: request.id }, 'Login succeeded');
    return reply.send(authResponseSchema.parse({
      tokenType: 'Bearer', accessToken: token, expiresAt: expiresAt.toISOString(), user,
    }));
  });

  app.post('/api/v1/auth/logout', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    await pool.query('UPDATE app_sessions SET revoked_at = now() WHERE token_hash = $1 AND revoked_at IS NULL', [request.auth.tokenHash]);
    request.log.info({ event: 'auth.logout.succeeded', userId: request.auth.userId, requestId: request.id }, 'Logout succeeded');
    return reply.code(204).send();
  });

  app.get('/api/v1/auth/me', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const user = userSchema.parse({ id: request.auth.userId, email: request.auth.email });
    return reply.send(userSchema.parse(user));
  });

  app.get<{ Params: { userId: string } }>('/api/v1/users/:userId', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ userId: z.string().uuid() }).strict().safeParse(request.params);
    if (!params.success) return sendError(reply, 400, 'invalid_request');
    if (params.data.userId !== request.auth.userId) return sendError(reply, 404, 'not_found');
    const result = await pool.query<{ id: string; email: string }>(
      'SELECT id, email FROM app_users WHERE id = $1 AND id = $2',
      [params.data.userId, request.auth.userId],
    );
    if (!result.rows[0]) return sendError(reply, 404, 'not_found');
    return reply.send(userSchema.parse(result.rows[0]));
  });

  app.post('/api/v1/ai/chat', { preHandler: authenticate }, async (request, reply) => {
    const parsed = chatRequestSchema.safeParse(request.body);
    if (!parsed.success) return sendError(reply, 400, 'invalid_request');
    if (!config.aiBaseUrl || !config.aiApiKey) return sendError(reply, 503, 'provider_not_configured');

    let response: Response;
    try {
      response = await providerFetch(`${config.aiBaseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${config.aiApiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ ...parsed.data, stream: false }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      request.log.warn({
        event: 'provider.request.failed',
        requestId: request.id,
        errorName: error instanceof Error ? error.name : 'unknown',
      }, 'AI provider request failed');
      return sendError(reply, 502, 'provider_unavailable');
    }

    if (!response.ok) {
      await response.body?.cancel();
      return sendError(reply, 502, 'provider_error');
    }
    let payload: unknown;
    try {
      payload = await readProviderJson(response);
    } catch {
      request.log.warn({ event: 'provider.response.invalid', requestId: request.id }, 'Provider returned an invalid response');
      return sendError(reply, 502, 'invalid_provider_response');
    }
    const output = providerResponseSchema.safeParse(payload);
    if (!output.success) {
      request.log.warn({ event: 'provider.response.invalid', requestId: request.id }, 'Provider returned an invalid response');
      return sendError(reply, 502, 'invalid_provider_response');
    }
    return reply.send(providerResponseSchema.parse(output.data));
  });

  app.setNotFoundHandler((_request, reply) => sendError(reply, 404, 'not_found'));
  app.setErrorHandler((error, request, reply) => {
    const status = (error as Error & { statusCode?: number }).statusCode ?? 500;
    if (status === 413) return sendError(reply, 413, 'request_too_large');
    if (status === 415) return sendError(reply, 415, 'unsupported_media_type');
    if (status === 429) return sendError(reply, 429, 'rate_limited');
    request.log.error({ requestId: request.id, errorName: error instanceof Error ? error.name : 'unknown' }, 'Unhandled API error');
    return sendError(reply, 500, 'internal_error');
  });

  return app;
}
