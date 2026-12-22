import cors from '@fastify/cors';
import rateLimit from '@fastify/rate-limit';
import Fastify, { type FastifyInstance, type FastifyReply, type preHandlerHookHandler } from 'fastify';
import { Pool } from 'pg';
import { z } from 'zod';
import type { AppConfig } from './config.js';
import { fastifyServerOptions } from './config.js';
import { hashPassword, verifyPassword } from './passwords.js';
import { createSessionToken, hashSessionToken, sessionExpiry } from './sessions.js';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

interface AuthContext {
  userId: string;
  email: string;
  tokenHash: string;
  role: string;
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
  'conversation_not_found',
  'tool_not_found',
  'invalid_tool_input',
  'tool_execution_failed',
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
const conversationCreateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  model: z.string().trim().min(1).max(120).nullable().optional(),
  systemPrompt: z.string().trim().max(30_000).nullable().optional(),
}).strict();
const conversationUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  model: z.string().trim().min(1).max(120).nullable().optional(),
  systemPrompt: z.string().trim().max(30_000).nullable().optional(),
}).strict().refine((value) => Object.keys(value).length > 0);
const conversationMessageCreateSchema = z.object({
  content: z.string().min(1).max(30_000),
  model: z.string().trim().min(1).max(120).optional(),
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

function providerEncryptionKey(): Buffer {
  const secret = process.env.CREDENTIAL_ENCRYPTION_KEY?.trim();
  if (!secret) throw new Error('CREDENTIAL_ENCRYPTION_KEY is required for provider credentials');
  return createHash('sha256').update(secret).digest();
}

function encryptProviderSecret(value: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', providerEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return `${iv.toString('base64url')}.${cipher.getAuthTag().toString('base64url')}.${ciphertext.toString('base64url')}`;
}

function decryptProviderSecret(value: string): string {
  const [ivPart, tagPart, ciphertextPart, ...extra] = value.split('.');
  if (!ivPart || !tagPart || !ciphertextPart || extra.length) throw new Error('Invalid provider credential');
  const decipher = createDecipheriv(
    'aes-256-gcm',
    providerEncryptionKey(),
    Buffer.from(ivPart, 'base64url'),
  );
  decipher.setAuthTag(Buffer.from(tagPart, 'base64url'));
  return Buffer.concat([
    decipher.update(Buffer.from(ciphertextPart, 'base64url')),
    decipher.final(),
  ]).toString('utf8');
}

function textChunks(text: string, size = 1200): string[] {
  const normalized = text.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const chunks: string[] = [];
  for (let index = 0; index < normalized.length; index += size) {
    chunks.push(normalized.slice(index, index + size));
  }
  return chunks;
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

function calculateExpression(expression: string): number {
  let index = 0;
  const skip = () => {
    while (/\s/.test(expression[index] ?? '') ) index++;
  };
  const number = (): number => {
    skip();
    const start = index;
    if (expression[index] === '+') index++;
    else if (expression[index] === '-') index++;
    while (/[0-9.]/.test(expression[index] ?? '') ) index++;
    if (start === index) throw new Error('Invalid number');
    const value = Number(expression.slice(start, index));
    if (!Number.isFinite(value)) throw new Error('Invalid number');
    return value;
  };
  const term = (): number => {
    let value = number();
    while (true) {
      skip();
      const operator = expression[index];
      if (operator === '*' || operator === '/') {
        index++;
        const right = number();
        value = operator === '*' ? value * right : value / right;
        if (!Number.isFinite(value)) throw new Error('Invalid result');
      } else return value;
    }
  };
  const sum = (): number => {
    let value = term();
    while (true) {
      skip();
      const operator = expression[index];
      if (operator === '+' || operator === '-') {
        index++;
        const right = term();
        value = operator === '+' ? value + right : value - right;
        if (!Number.isFinite(value)) throw new Error('Invalid result');
      } else return value;
    }
  };
  const result = sum();
  skip();
  if (index !== expression.length) throw new Error('Unexpected expression content');
  return result;
}

export async function createApi(config: AppConfig, options: CreateApiOptions = {}): Promise<FastifyInstance> {
  const ownsPool = !options.pool;
  const pool = options.pool ?? new Pool({ connectionString: config.databaseUrl });
  const serverOptions = fastifyServerOptions(config);
  if (options.logger !== undefined) serverOptions.logger = options.logger;
  const app = Fastify(serverOptions);
  const providerFetch = options.fetchImpl ?? fetch;

  await pool.query(
    `INSERT INTO app_tools (id, name, description, category, version, input_schema, output_schema, permission, timeout_ms)
     VALUES
       ('calculator', 'Calculator', 'Evaluate a bounded arithmetic expression.', 'Information', '1.0.0',
        '{"type":"object","required":["expression"],"properties":{"expression":{"type":"string","maxLength":200}},"additionalProperties":false}'::jsonb,
        '{"type":"object","required":["result"],"properties":{"result":{"type":"number"}},"additionalProperties":false}'::jsonb,
        'execute', 1000),
       ('json-processing', 'JSON Processing', 'Validate, minify or pretty-print JSON.', 'Information', '1.0.0',
        '{"type":"object","required":["text","operation"],"properties":{"text":{"type":"string","maxLength":100000},"operation":{"type":"string","enum":["validate","minify","pretty"]}},"additionalProperties":false}'::jsonb,
        '{"type":"object","required":["valid"],"properties":{"valid":{"type":"boolean"},"text":{"type":"string"}},"additionalProperties":false}'::jsonb,
        'execute', 1000),
       ('date-time', 'Date and Time', 'Get the current UTC date and time or format an ISO timestamp.', 'Information', '1.0.0',
        '{"type":"object","properties":{"timestamp":{"type":"string","format":"date-time"}},"additionalProperties":false}'::jsonb,
        '{"type":"object","required":["iso","unixSeconds"],"properties":{"iso":{"type":"string"},"unixSeconds":{"type":"integer"}},"additionalProperties":false}'::jsonb,
        'execute', 1000)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name,
       description = EXCLUDED.description,
       category = EXCLUDED.category,
       version = EXCLUDED.version,
       input_schema = EXCLUDED.input_schema,
       output_schema = EXCLUDED.output_schema,
       permission = EXCLUDED.permission,
       timeout_ms = EXCLUDED.timeout_ms,
       enabled = true`,
  );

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
    methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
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
      const result = await pool.query<{ id: string; email: string; role: string }>(
        `SELECT u.id, u.email, u.role
           FROM app_sessions s
           JOIN app_users u ON u.id = s.user_id
          WHERE s.token_hash = $1 AND s.revoked_at IS NULL
            AND s.expires_at > now() AND u.suspended_at IS NULL`,
        [tokenHash],
      );
      const user = result.rows[0];
      if (!user) {
        request.log.warn({ event: 'auth.session.rejected', requestId: request.id }, 'Authentication rejected');
        sendError(reply, 401, 'unauthorized');
        return;
      }
      request.auth = { userId: user.id, email: user.email, tokenHash, role: user.role };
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

  app.get('/api/v1/tools', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const result = await pool.query(
      `SELECT id, name, description, category, version, input_schema, output_schema, permission, timeout_ms, enabled
         FROM app_tools
        WHERE enabled = true
        ORDER BY category, name`,
    );
    return reply.send({
      tools: result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        category: row.category,
        version: row.version,
        inputSchema: row.input_schema,
        outputSchema: row.output_schema,
        permission: row.permission,
        timeoutMs: row.timeout_ms,
        enabled: row.enabled,
      })),
    });
  });

  app.get<{ Params: { toolId: string } }>('/api/v1/tools/:toolId', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const result = await pool.query(
      `SELECT id, name, description, category, version, input_schema, output_schema, permission, timeout_ms, enabled
         FROM app_tools WHERE id = $1 AND enabled = true`,
      [request.params.toolId],
    );
    if (!result.rows[0]) return sendError(reply, 404, 'tool_not_found');
    const row = result.rows[0];
    return reply.send({
      id: row.id,
      name: row.name,
      description: row.description,
      category: row.category,
      version: row.version,
      inputSchema: row.input_schema,
      outputSchema: row.output_schema,
      permission: row.permission,
      timeoutMs: row.timeout_ms,
      enabled: row.enabled,
    });
  });

  app.post<{ Params: { toolId: string } }>('/api/v1/tools/:toolId/execute', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const tool = await pool.query<{ id: string; timeout_ms: number }>(
      'SELECT id, timeout_ms FROM app_tools WHERE id = $1 AND enabled = true',
      [request.params.toolId],
    );
    if (!tool.rows[0]) return sendError(reply, 404, 'tool_not_found');
    const inserted = await pool.query<{ id: string }>(
      `INSERT INTO app_tool_executions (tool_id, user_id, status, input)
       VALUES ($1, $2, 'running', $3) RETURNING id`,
      [tool.rows[0].id, request.auth.userId, JSON.stringify(request.body ?? {})],
    );
    const executionId = inserted.rows[0].id;
    try {
      let output: unknown;
      if (tool.rows[0].id === 'calculator') {
        const parsed = z.object({ expression: z.string().trim().min(1).max(200) }).strict().safeParse(request.body);
        if (!parsed.success) throw new Error('invalid_tool_input');
        try {
          output = { result: calculateExpression(parsed.data.expression) };
        } catch {
          throw new Error('invalid_tool_input');
        }
      } else if (tool.rows[0].id === 'json-processing') {
        const parsed = z.object({
          text: z.string().max(100_000),
          operation: z.enum(['validate', 'minify', 'pretty']),
        }).strict().safeParse(request.body);
        if (!parsed.success) throw new Error('invalid_tool_input');
        let value: unknown;
        try {
          value = JSON.parse(parsed.data.text);
        } catch {
          if (parsed.data.operation === 'validate') output = { valid: false };
          else throw new Error('invalid_tool_input');
        }
        if (output === undefined) {
          if (parsed.data.operation === 'validate') output = { valid: true };
          if (parsed.data.operation === 'minify') output = { valid: true, text: JSON.stringify(value) };
          if (parsed.data.operation === 'pretty') output = { valid: true, text: JSON.stringify(value, null, 2) };
        }
      } else if (tool.rows[0].id === 'date-time') {
        const parsed = z.object({ timestamp: z.string().datetime().optional() }).strict().safeParse(request.body);
        if (!parsed.success) throw new Error('invalid_tool_input');
        const date = parsed.data.timestamp ? new Date(parsed.data.timestamp) : new Date();
        if (Number.isNaN(date.getTime())) throw new Error('invalid_tool_input');
        output = { iso: date.toISOString(), unixSeconds: Math.floor(date.getTime() / 1000) };
      } else {
        throw new Error('tool_execution_failed');
      }
      await pool.query(
        `UPDATE app_tool_executions
            SET status = 'succeeded', output = $2, completed_at = now()
          WHERE id = $1`,
        [executionId, JSON.stringify(output)],
      );
      return reply.send({ executionId, status: 'succeeded', output });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'tool_execution_failed';
      const isInvalidInput = message === 'invalid_tool_input';
      await pool.query(
        `UPDATE app_tool_executions
            SET status = 'failed', error = $2, completed_at = now()
          WHERE id = $1`,
        [executionId, isInvalidInput ? 'Invalid tool input' : 'Tool execution failed'],
      );
      return sendError(reply, isInvalidInput ? 400 : 500, isInvalidInput ? 'invalid_tool_input' : 'tool_execution_failed');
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

  app.get('/api/v1/admin/providers', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    if (!['administrator', 'super_administrator'].includes(request.auth.role)) return sendError(reply, 404, 'not_found');
    const result = await pool.query(
      `SELECT id, name, kind, base_url, credential_label, enabled, created_at, updated_at
         FROM app_providers ORDER BY name`,
    );
    return reply.send({
      providers: result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        kind: row.kind,
        baseUrl: row.base_url,
        credentialConfigured: row.credential_label != null,
        credentialLabel: row.credential_label,
        enabled: row.enabled,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      })),
    });
  });

  app.post('/api/v1/admin/providers', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    if (!['administrator', 'super_administrator'].includes(request.auth.role)) return sendError(reply, 404, 'not_found');
    const body = z.object({
      id: z.string().regex(/^[a-z0-9-]{2,64}$/),
      name: z.string().trim().min(1).max(120),
      kind: z.enum(['openai-compatible', 'groq', 'pollinations', 'ollama', 'local']),
      baseUrl: z.string().url().max(500),
      apiKey: z.string().min(1).max(4096).optional(),
      enabled: z.boolean().optional(),
    }).strict().safeParse(request.body);
    if (!body.success) return sendError(reply, 400, 'invalid_request');
    let parsed: URL;
    try { parsed = new URL(body.data.baseUrl); } catch { return sendError(reply, 400, 'invalid_request'); }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.hash) {
      return sendError(reply, 400, 'invalid_request');
    }
    if (config.nodeEnv === 'production' && parsed.protocol !== 'https:') return sendError(reply, 400, 'invalid_request');
    let ciphertext: string | null = null;
    let credentialLabel: string | null = null;
    if (body.data.apiKey) {
      if (!process.env.CREDENTIAL_ENCRYPTION_KEY?.trim()) return sendError(reply, 503, 'service_unavailable');
      ciphertext = encryptProviderSecret(body.data.apiKey);
      credentialLabel = 'API key';
    }
    const result = await pool.query(
      `INSERT INTO app_providers
         (id, name, kind, base_url, credential_ciphertext, credential_label, enabled)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         kind = EXCLUDED.kind,
         base_url = EXCLUDED.base_url,
         credential_ciphertext = COALESCE(EXCLUDED.credential_ciphertext, app_providers.credential_ciphertext),
         credential_label = COALESCE(EXCLUDED.credential_label, app_providers.credential_label),
         enabled = EXCLUDED.enabled,
         updated_at = now()
       RETURNING id, name, kind, base_url, credential_label, enabled, created_at, updated_at`,
      [body.data.id, body.data.name, body.data.kind, parsed.toString().replace(/\/$/, ''),
       ciphertext, credentialLabel, body.data.enabled ?? false],
    );
    await pool.query(
      `INSERT INTO app_admin_audit (actor_user_id, action, target_type, target_id, metadata)
       VALUES ($1, 'provider.upsert', 'provider', $2, '{}'::jsonb)`,
      [request.auth.userId, body.data.id],
    );
    const row = result.rows[0];
    return reply.code(201).send({
      id: row.id,
      name: row.name,
      kind: row.kind,
      baseUrl: row.base_url,
      credentialConfigured: row.credential_label != null,
      credentialLabel: row.credential_label,
      enabled: row.enabled,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    });
  });

  app.post<{ Params: { providerId: string } }>('/api/v1/admin/providers/:providerId/health', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    if (!['administrator', 'super_administrator'].includes(request.auth.role)) return sendError(reply, 404, 'not_found');
    const result = await pool.query(
      'SELECT id, name, base_url, credential_ciphertext, enabled FROM app_providers WHERE id = $1',
      [request.params.providerId],
    );
    if (!result.rows[0]) return sendError(reply, 404, 'not_found');
    const provider = result.rows[0];
    if (!provider.enabled) return reply.send({ providerId: provider.id, status: 'disabled', checkedAt: new Date().toISOString() });
    if (!provider.credential_ciphertext) return reply.send({ providerId: provider.id, status: 'requires_configuration', checkedAt: new Date().toISOString() });
    return reply.send({ providerId: provider.id, status: 'configured', checkedAt: new Date().toISOString() });
  });

  app.post('/api/v1/knowledge-bases', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const body = z.object({
      name: z.string().trim().min(1).max(200),
      description: z.string().trim().max(1000).optional(),
    }).strict().safeParse(request.body);
    if (!body.success) return sendError(reply, 400, 'invalid_request');
    const result = await pool.query(
      `INSERT INTO app_knowledge_bases (user_id, name, description)
       VALUES ($1, $2, $3)
       RETURNING id, name, description, created_at, updated_at`,
      [request.auth.userId, body.data.name, body.data.description ?? null],
    );
    const row = result.rows[0];
    return reply.code(201).send({
      id: row.id,
      name: row.name,
      description: row.description,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    });
  });

  app.get('/api/v1/knowledge-bases', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const result = await pool.query(
      `SELECT id, name, description, created_at, updated_at
         FROM app_knowledge_bases WHERE user_id = $1
         ORDER BY updated_at DESC`,
      [request.auth.userId],
    );
    return reply.send({
      knowledgeBases: result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        description: row.description,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      })),
    });
  });

  app.post<{ Params: { knowledgeBaseId: string } }>('/api/v1/knowledge-bases/:knowledgeBaseId/documents', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ knowledgeBaseId: z.string().uuid() }).safeParse(request.params);
    const body = z.object({
      name: z.string().trim().min(1).max(255),
      mimeType: z.enum(['text/plain', 'text/markdown', 'application/json', 'text/csv']),
      content: z.string().min(1).max(2_000_000),
    }).strict().safeParse(request.body);
    if (!params.success || !body.success) return sendError(reply, 400, 'invalid_request');
    const owned = await pool.query(
      'SELECT id FROM app_knowledge_bases WHERE id = $1 AND user_id = $2',
      [params.data.knowledgeBaseId, request.auth.userId],
    );
    if (!owned.rows[0]) return sendError(reply, 404, 'not_found');
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const inserted = await client.query(
        `INSERT INTO app_knowledge_documents
           (knowledge_base_id, user_id, name, mime_type, status, byte_size, content)
         VALUES ($1, $2, $3, $4, 'indexing', $5, $6)
         RETURNING id, name, mime_type, status, byte_size, created_at`,
        [params.data.knowledgeBaseId, request.auth.userId, body.data.name, body.data.mimeType,
         Buffer.byteLength(body.data.content, 'utf8'), body.data.content],
      );
      const document = inserted.rows[0];
      const chunks = textChunks(body.data.content);
      for (let index = 0; index < chunks.length; index++) {
        await client.query(
          `INSERT INTO app_document_chunks
             (document_id, knowledge_base_id, user_id, chunk_index, content, search_vector, metadata)
           VALUES ($1, $2, $3, $4, $5, to_tsvector('simple', $5), $6)`,
          [document.id, params.data.knowledgeBaseId, request.auth.userId, index, chunks[index],
           JSON.stringify({ name: body.data.name, mimeType: body.data.mimeType })],
        );
      }
      await client.query(
        `UPDATE app_knowledge_documents
            SET status = 'indexed', indexed_at = now()
          WHERE id = $1`,
        [document.id],
      );
      await client.query(
        `UPDATE app_knowledge_bases SET updated_at = now() WHERE id = $1`,
        [params.data.knowledgeBaseId],
      );
      await client.query('COMMIT');
      return reply.code(201).send({
        id: document.id,
        name: document.name,
        mimeType: document.mime_type,
        status: 'indexed',
        byteSize: document.byte_size,
        chunkCount: chunks.length,
        createdAt: document.created_at.toISOString(),
      });
    } catch {
      await client.query('ROLLBACK');
      throw new Error('internal_error');
    } finally {
      client.release();
    }
  });

  app.post<{ Params: { knowledgeBaseId: string } }>('/api/v1/knowledge-bases/:knowledgeBaseId/search', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ knowledgeBaseId: z.string().uuid() }).safeParse(request.params);
    const body = z.object({ query: z.string().trim().min(1).max(500), limit: z.number().int().min(1).max(50).optional() }).strict().safeParse(request.body);
    if (!params.success || !body.success) return sendError(reply, 400, 'invalid_request');
    const owned = await pool.query(
      'SELECT id FROM app_knowledge_bases WHERE id = $1 AND user_id = $2',
      [params.data.knowledgeBaseId, request.auth.userId],
    );
    if (!owned.rows[0]) return sendError(reply, 404, 'not_found');
    const result = await pool.query(
      `SELECT c.id, c.document_id, d.name AS document_name, c.chunk_index, c.content,
              ts_rank_cd(c.search_vector, plainto_tsquery('simple', $3)) AS rank
         FROM app_document_chunks c
         JOIN app_knowledge_documents d ON d.id = c.document_id
        WHERE c.knowledge_base_id = $1 AND c.user_id = $2
          AND c.search_vector @@ plainto_tsquery('simple', $3)
        ORDER BY rank DESC
        LIMIT $4`,
      [params.data.knowledgeBaseId, request.auth.userId, body.data.query, body.data.limit ?? 10],
    );
    return reply.send({
      results: result.rows.map((row) => ({
        chunkId: row.id,
        documentId: row.document_id,
        documentName: row.document_name,
        chunkIndex: row.chunk_index,
        content: row.content,
        rank: Number(row.rank),
      })),
    });
  });

  app.post('/api/v1/agents', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const body = z.object({
      name: z.string().trim().min(1).max(120),
      instructions: z.string().trim().min(1).max(30_000),
      model: z.string().trim().min(1).max(120).nullable().optional(),
      maxIterations: z.number().int().min(1).max(10).optional(),
    }).strict().safeParse(request.body);
    if (!body.success) return sendError(reply, 400, 'invalid_request');
    const result = await pool.query(
      `INSERT INTO app_agents (user_id, name, instructions, model, max_iterations)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, name, instructions, model, enabled, max_iterations, created_at, updated_at`,
      [request.auth.userId, body.data.name, body.data.instructions, body.data.model ?? null,
       body.data.maxIterations ?? 5],
    );
    const row = result.rows[0];
    return reply.code(201).send({
      id: row.id,
      name: row.name,
      instructions: row.instructions,
      model: row.model,
      enabled: row.enabled,
      maxIterations: row.max_iterations,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    });
  });

  app.get('/api/v1/agents', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const result = await pool.query(
      `SELECT id, name, instructions, model, enabled, max_iterations, created_at, updated_at
         FROM app_agents WHERE user_id = $1 ORDER BY updated_at DESC`,
      [request.auth.userId],
    );
    return reply.send({
      agents: result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        instructions: row.instructions,
        model: row.model,
        enabled: row.enabled,
        maxIterations: row.max_iterations,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      })),
    });
  });

  app.post<{ Params: { agentId: string } }>('/api/v1/agents/:agentId/run', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ agentId: z.string().uuid() }).safeParse(request.params);
    const body = z.object({ input: z.string().trim().min(1).max(30_000) }).strict().safeParse(request.body);
    if (!params.success || !body.success) return sendError(reply, 400, 'invalid_request');
    const agent = await pool.query(
      `SELECT id, instructions, model, max_iterations, enabled
         FROM app_agents WHERE id = $1 AND user_id = $2`,
      [params.data.agentId, request.auth.userId],
    );
    if (!agent.rows[0] || !agent.rows[0].enabled) return sendError(reply, 404, 'not_found');
    if (!config.aiBaseUrl || !config.aiApiKey) return sendError(reply, 503, 'provider_not_configured');
    const execution = await pool.query(
      `INSERT INTO app_agent_executions (agent_id, user_id, status, input)
       VALUES ($1, $2, 'running', $3) RETURNING id`,
      [params.data.agentId, request.auth.userId, body.data.input],
    );
    const executionId = execution.rows[0].id;
    try {
      const response = await providerFetch(`${config.aiBaseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${config.aiApiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: agent.rows[0].model ?? 'default',
          messages: [
            { role: 'system', content: agent.rows[0].instructions },
            { role: 'user', content: body.data.input },
          ],
          stream: false,
        }),
        signal: AbortSignal.timeout(60_000),
      });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error('provider_error');
      }
      const payload = await readProviderJson(response);
      const output = providerResponseSchema.safeParse(payload);
      if (!output.success) throw new Error('invalid_provider_response');
      const content = output.data.choices[0]?.message.content;
      if (!content) throw new Error('invalid_provider_response');
      await pool.query(
        `UPDATE app_agent_executions
            SET status = 'succeeded', output = $2, iteration_count = 1, completed_at = now()
          WHERE id = $1`,
        [executionId, content],
      );
      return reply.send({ executionId, status: 'succeeded', iterationCount: 1, output: content });
    } catch (error) {
      const normalized = error instanceof Error ? error.name : 'provider_error';
      await pool.query(
        `UPDATE app_agent_executions
            SET status = 'failed', error = $2, completed_at = now()
          WHERE id = $1`,
        [executionId, normalized],
      );
      return sendError(reply, 502, 'provider_unavailable');
    }
  });

  app.post('/api/v1/sandbox/workspaces', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const body = z.object({ name: z.string().trim().min(1).max(120) }).strict().safeParse(request.body);
    if (!body.success) return sendError(reply, 400, 'invalid_request');
    const result = await pool.query(
      `INSERT INTO app_sandbox_workspaces (user_id, name, status)
       VALUES ($1, $2, 'provisioned')
       RETURNING id, name, status, created_at`,
      [request.auth.userId, body.data.name],
    );
    const row = result.rows[0];
    return reply.code(201).send({
      id: row.id,
      name: row.name,
      status: 'BLOCKED',
      liveExecution: false,
      createdAt: row.created_at.toISOString(),
    });
  });

  app.get('/api/v1/integrations', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const result = await pool.query(
      `SELECT id, name, category, enabled, credential_label, updated_at
         FROM app_integrations ORDER BY category, name`,
    );
    return reply.send({
      integrations: result.rows.map((row) => ({
        id: row.id,
        name: row.name,
        category: row.category,
        status: row.enabled ? 'configured' : 'requires_configuration',
        credentialConfigured: row.credential_label != null,
        enabled: row.enabled,
        updatedAt: row.updated_at.toISOString(),
      })),
    });
  });

  app.post<{ Params: { workspaceId: string } }>('/api/v1/sandbox/workspaces/:workspaceId/execute', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ workspaceId: z.string().uuid() }).safeParse(request.params);
    const body = z.object({ command: z.string().trim().min(1).max(4096) }).strict().safeParse(request.body);
    if (!params.success || !body.success) return sendError(reply, 400, 'invalid_request');
    const owned = await pool.query(
      'SELECT id FROM app_sandbox_workspaces WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL',
      [params.data.workspaceId, request.auth.userId],
    );
    if (!owned.rows[0]) return sendError(reply, 404, 'not_found');
    const execution = await pool.query(
      `INSERT INTO app_sandbox_executions
         (workspace_id, user_id, command, status, audit_result)
       VALUES ($1, $2, $3, 'blocked', 'live execution unavailable: isolated worker infrastructure is not provisioned')
       RETURNING id, status, audit_result, started_at`,
      [params.data.workspaceId, request.auth.userId, body.data.command],
    );
    const row = execution.rows[0];
    return reply.code(202).send({
      executionId: row.id,
      status: 'BLOCKED',
      liveExecution: false,
      reason: row.audit_result,
      startedAt: row.started_at.toISOString(),
    });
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

  app.post('/api/v1/conversations', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const parsed = conversationCreateSchema.safeParse(request.body);
    if (!parsed.success) return sendError(reply, 400, 'invalid_request');
    const title = parsed.data.title ?? 'New conversation';
    const result = await pool.query(
      `INSERT INTO app_conversations (user_id, title, model, system_prompt)
       VALUES ($1, $2, $3, $4)
       RETURNING id, title, model, system_prompt, created_at, updated_at`,
      [request.auth.userId, title, parsed.data.model ?? null, parsed.data.systemPrompt ?? null],
    );
    const row = result.rows[0];
    return reply.code(201).send({
      id: row.id,
      title: row.title,
      model: row.model,
      systemPrompt: row.system_prompt,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    });
  });

  app.get<{ Querystring: { search?: string; limit?: string; cursor?: string } }>('/api/v1/conversations', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const query = z.object({
      search: z.string().trim().max(200).optional(),
      limit: z.coerce.number().int().min(1).max(100).optional(),
      cursor: z.string().datetime().optional(),
    }).safeParse(request.query);
    if (!query.success) return sendError(reply, 400, 'invalid_request');
    const limit = query.data.limit ?? 30;
    const search = query.data.search;
    const cursor = query.data.cursor ? new Date(query.data.cursor) : null;
    const result = await pool.query(
      `SELECT c.id, c.title, c.model, c.system_prompt, c.created_at, c.updated_at
         FROM app_conversations c
        WHERE c.user_id = $1
          AND ($2::text IS NULL OR c.title ILIKE '%' || $2 || '%' OR EXISTS (
            SELECT 1 FROM app_messages m
             WHERE m.conversation_id = c.id AND m.user_id = c.user_id
               AND m.content ILIKE '%' || $2 || '%'))
          AND ($3::timestamptz IS NULL OR c.updated_at < $3)
        ORDER BY c.updated_at DESC, c.id DESC
        LIMIT $4`,
      [request.auth.userId, search ?? null, cursor, limit],
    );
    return reply.send({
      conversations: result.rows.map((row) => ({
        id: row.id,
        title: row.title,
        model: row.model,
        systemPrompt: row.system_prompt,
        createdAt: row.created_at.toISOString(),
        updatedAt: row.updated_at.toISOString(),
      })),
    });
  });

  app.get<{ Params: { conversationId: string } }>('/api/v1/conversations/:conversationId', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const parsed = z.object({ conversationId: z.string().uuid() }).safeParse(request.params);
    if (!parsed.success) return sendError(reply, 400, 'invalid_request');
    const conversation = await pool.query(
      `SELECT id, title, model, system_prompt, created_at, updated_at
         FROM app_conversations
        WHERE id = $1 AND user_id = $2`,
      [parsed.data.conversationId, request.auth.userId],
    );
    if (!conversation.rows[0]) return sendError(reply, 404, 'conversation_not_found');
    const messages = await pool.query(
      `SELECT id, role, content, model, prompt_tokens, completion_tokens, total_tokens, created_at
         FROM app_messages
        WHERE conversation_id = $1 AND user_id = $2 AND deleted_at IS NULL
        ORDER BY created_at ASC, id ASC`,
      [parsed.data.conversationId, request.auth.userId],
    );
    const row = conversation.rows[0];
    return reply.send({
      id: row.id,
      title: row.title,
      model: row.model,
      systemPrompt: row.system_prompt,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
      messages: messages.rows.map((message) => ({
        id: message.id,
        role: message.role,
        content: message.content,
        model: message.model,
        usage: message.prompt_tokens == null ? null : {
          promptTokens: message.prompt_tokens,
          completionTokens: message.completion_tokens,
          totalTokens: message.total_tokens,
        },
        createdAt: message.created_at.toISOString(),
      })),
    });
  });

  app.patch<{ Params: { conversationId: string } }>('/api/v1/conversations/:conversationId', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ conversationId: z.string().uuid() }).safeParse(request.params);
    const body = conversationUpdateSchema.safeParse(request.body);
    if (!params.success || !body.success) return sendError(reply, 400, 'invalid_request');
    const fields: string[] = [];
    const values: unknown[] = [];
    if (body.data.title !== undefined) { fields.push(`title = $${fields.length + 3}`); values.push(body.data.title); }
    if (body.data.model !== undefined) { fields.push(`model = $${fields.length + 3}`); values.push(body.data.model); }
    if (body.data.systemPrompt !== undefined) { fields.push(`system_prompt = $${fields.length + 3}`); values.push(body.data.systemPrompt); }
    fields.push(`updated_at = now()`);
    const result = await pool.query(
      `UPDATE app_conversations SET ${fields.join(', ')}
       WHERE id = $1 AND user_id = $2
       RETURNING id, title, model, system_prompt, created_at, updated_at`,
      [params.data.conversationId, request.auth.userId, ...values],
    );
    if (!result.rows[0]) return sendError(reply, 404, 'conversation_not_found');
    const row = result.rows[0];
    return reply.send({
      id: row.id,
      title: row.title,
      model: row.model,
      systemPrompt: row.system_prompt,
      createdAt: row.created_at.toISOString(),
      updatedAt: row.updated_at.toISOString(),
    });
  });

  app.delete<{ Params: { conversationId: string } }>('/api/v1/conversations/:conversationId', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ conversationId: z.string().uuid() }).safeParse(request.params);
    if (!params.success) return sendError(reply, 400, 'invalid_request');
    const result = await pool.query(
      'DELETE FROM app_conversations WHERE id = $1 AND user_id = $2',
      [params.data.conversationId, request.auth.userId],
    );
    if (result.rowCount === 0) return sendError(reply, 404, 'conversation_not_found');
    return reply.code(204).send();
  });

  app.patch<{ Params: { conversationId: string; messageId: string } }>('/api/v1/conversations/:conversationId/messages/:messageId', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({
      conversationId: z.string().uuid(),
      messageId: z.string().uuid(),
    }).safeParse(request.params);
    const body = z.object({ content: z.string().trim().min(1).max(30_000) }).strict().safeParse(request.body);
    if (!params.success || !body.success) return sendError(reply, 400, 'invalid_request');
    const result = await pool.query(
      `UPDATE app_messages m
          SET content = $3, edited_at = now()
         FROM app_conversations c
        WHERE m.id = $1 AND m.conversation_id = $2
          AND c.id = m.conversation_id AND c.user_id = $4
          AND m.user_id = $4 AND m.role = 'user' AND m.deleted_at IS NULL
        RETURNING m.id, m.role, m.content, m.model, m.created_at, m.edited_at`,
      [params.data.messageId, params.data.conversationId, body.data.content, request.auth.userId],
    );
    if (!result.rows[0]) return sendError(reply, 404, 'conversation_not_found');
    await pool.query(
      `UPDATE app_conversations SET updated_at = now()
        WHERE id = $1 AND user_id = $2`,
      [params.data.conversationId, request.auth.userId],
    );
    const row = result.rows[0];
    return reply.send({
      id: row.id,
      role: row.role,
      content: row.content,
      model: row.model,
      usage: null,
      createdAt: row.created_at.toISOString(),
      editedAt: row.edited_at?.toISOString() ?? null,
    });
  });

  app.delete<{ Params: { conversationId: string; messageId: string } }>('/api/v1/conversations/:conversationId/messages/:messageId', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({
      conversationId: z.string().uuid(),
      messageId: z.string().uuid(),
    }).safeParse(request.params);
    if (!params.success) return sendError(reply, 400, 'invalid_request');
    const result = await pool.query(
      `UPDATE app_messages m
          SET deleted_at = now()
         FROM app_conversations c
        WHERE m.id = $1 AND m.conversation_id = $2
          AND c.id = m.conversation_id AND c.user_id = $3
          AND m.user_id = $3 AND m.deleted_at IS NULL
        RETURNING m.id`,
      [params.data.messageId, params.data.conversationId, request.auth.userId],
    );
    if (!result.rows[0]) return sendError(reply, 404, 'conversation_not_found');
    return reply.code(204).send();
  });

  app.post<{ Params: { conversationId: string; messageId: string } }>('/api/v1/conversations/:conversationId/messages/:messageId/regenerate', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({
      conversationId: z.string().uuid(),
      messageId: z.string().uuid(),
    }).safeParse(request.params);
    if (!params.success) return sendError(reply, 400, 'invalid_request');
    const source = await pool.query(
      `SELECT m.id, m.role
         FROM app_messages m
         JOIN app_conversations c ON c.id = m.conversation_id
        WHERE m.id = $1 AND m.conversation_id = $2
          AND c.user_id = $3 AND m.user_id = $3
          AND m.role = 'assistant' AND m.deleted_at IS NULL`,
      [params.data.messageId, params.data.conversationId, request.auth.userId],
    );
    if (!source.rows[0]) return sendError(reply, 404, 'conversation_not_found');
    await pool.query(
      `UPDATE app_messages SET deleted_at = now()
        WHERE id = $1 AND conversation_id = $2 AND user_id = $3`,
      [params.data.messageId, params.data.conversationId, request.auth.userId],
    );
    const conversation = await pool.query(
      `SELECT id, model, system_prompt
         FROM app_conversations WHERE id = $1 AND user_id = $2`,
      [params.data.conversationId, request.auth.userId],
    );
    if (!conversation.rows[0]) return sendError(reply, 404, 'conversation_not_found');
    if (!config.aiBaseUrl || !config.aiApiKey) return sendError(reply, 503, 'provider_not_configured');
    const history = await pool.query<{ role: 'system' | 'user' | 'assistant'; content: string }>(
      `SELECT role, content
         FROM app_messages
        WHERE conversation_id = $1 AND user_id = $2 AND deleted_at IS NULL
        ORDER BY created_at ASC, id ASC
        LIMIT 80`,
      [params.data.conversationId, request.auth.userId],
    );
    const model = conversation.rows[0].model ?? 'default';
    const messages = [
      ...(conversation.rows[0].system_prompt ? [{ role: 'system' as const, content: conversation.rows[0].system_prompt }] : []),
      ...history.rows,
    ];
    let response: Response;
    try {
      response = await providerFetch(`${config.aiBaseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${config.aiApiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages, stream: false }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      return sendError(reply, 502, 'provider_unavailable');
    }
    if (!response.ok) {
      await response.body?.cancel();
      return sendError(reply, 502, 'provider_error');
    }
    let payload: unknown;
    try { payload = await readProviderJson(response); } catch { return sendError(reply, 502, 'invalid_provider_response'); }
    const output = providerResponseSchema.safeParse(payload);
    if (!output.success) return sendError(reply, 502, 'invalid_provider_response');
    const content = output.data.choices[0]?.message.content;
    if (!content) return sendError(reply, 502, 'invalid_provider_response');
    const usage = output.data.usage;
    const result = await pool.query(
      `INSERT INTO app_messages
         (conversation_id, user_id, role, content, model, prompt_tokens, completion_tokens, total_tokens)
       VALUES ($1, $2, 'assistant', $3, $4, $5, $6, $7)
       RETURNING id, role, content, model, prompt_tokens, completion_tokens, total_tokens, created_at`,
      [params.data.conversationId, request.auth.userId, content, output.data.model,
       usage?.prompt_tokens ?? null, usage?.completion_tokens ?? null, usage?.total_tokens ?? null],
    );
    const row = result.rows[0];
    return reply.send({
      id: row.id,
      role: row.role,
      content: row.content,
      model: row.model,
      usage: usage ? {
        promptTokens: usage.prompt_tokens,
        completionTokens: usage.completion_tokens,
        totalTokens: usage.total_tokens,
      } : null,
      createdAt: row.created_at.toISOString(),
    });
  });

  app.post<{ Params: { conversationId: string } }>('/api/v1/conversations/:conversationId/messages', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ conversationId: z.string().uuid() }).safeParse(request.params);
    const body = conversationMessageCreateSchema.safeParse(request.body);
    if (!params.success || !body.success) return sendError(reply, 400, 'invalid_request');

    const conversationResult = await pool.query(
      `SELECT id, title, model, system_prompt
         FROM app_conversations
        WHERE id = $1 AND user_id = $2`,
      [params.data.conversationId, request.auth.userId],
    );
    const conversation = conversationResult.rows[0];
    if (!conversation) return sendError(reply, 404, 'conversation_not_found');
    if (!config.aiBaseUrl || !config.aiApiKey) return sendError(reply, 503, 'provider_not_configured');

    const model = body.data.model ?? conversation.model ?? 'default';
    const history = await pool.query<{ role: 'system' | 'user' | 'assistant'; content: string }>(
      `SELECT role, content
         FROM app_messages
        WHERE conversation_id = $1 AND user_id = $2
        ORDER BY created_at ASC, id ASC
        LIMIT 80`,
      [conversation.id, request.auth.userId],
    );
    const messages = [
      ...(conversation.system_prompt ? [{ role: 'system' as const, content: conversation.system_prompt }] : []),
      ...history.rows,
      { role: 'user' as const, content: body.data.content },
    ];

    const client = await pool.connect();
    let userMessageId: string;
    try {
      await client.query('BEGIN');
      const inserted = await client.query<{ id: string }>(
        `INSERT INTO app_messages (conversation_id, user_id, role, content, model)
         VALUES ($1, $2, 'user', $3, $4) RETURNING id`,
        [conversation.id, request.auth.userId, body.data.content, model],
      );
      userMessageId = inserted.rows[0].id;
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    let response: Response;
    try {
      response = await providerFetch(`${config.aiBaseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: { authorization: `Bearer ${config.aiApiKey}`, 'content-type': 'application/json' },
        body: JSON.stringify({ model, messages, stream: false }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch (error) {
      request.log.warn({ event: 'conversation.provider.failed', requestId: request.id }, 'Conversation provider request failed');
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
      return sendError(reply, 502, 'invalid_provider_response');
    }
    const output = providerResponseSchema.safeParse(payload);
    if (!output.success) return sendError(reply, 502, 'invalid_provider_response');
    const completion = output.data;
    const assistantContent = completion.choices[0]?.message.content ?? completion.choices[0]?.message.refusal ?? '';
    if (!assistantContent) return sendError(reply, 502, 'invalid_provider_response');

    const usage = completion.usage;
    const assistant = await pool.query(
      `INSERT INTO app_messages
         (conversation_id, user_id, role, content, model, prompt_tokens, completion_tokens, total_tokens)
       VALUES ($1, $2, 'assistant', $3, $4, $5, $6, $7)
       RETURNING id, created_at`,
      [
        conversation.id,
        request.auth.userId,
        assistantContent,
        completion.model,
        usage?.prompt_tokens ?? null,
        usage?.completion_tokens ?? null,
        usage?.total_tokens ?? null,
      ],
    );
    await pool.query(
      `UPDATE app_conversations
          SET model = COALESCE($2, model),
              title = CASE WHEN title = 'New conversation' THEN LEFT($3, 200) ELSE title END,
              updated_at = now()
        WHERE id = $1 AND user_id = $4`,
      [conversation.id, body.data.model ?? null, body.data.content, request.auth.userId],
    );

    return reply.send({
      conversationId: conversation.id,
      userMessage: {
        id: userMessageId,
        role: 'user',
        content: body.data.content,
        model,
        createdAt: new Date().toISOString(),
      },
      assistantMessage: {
        id: assistant.rows[0].id,
        role: 'assistant',
        content: assistantContent,
        model: completion.model,
        usage: usage ? {
          promptTokens: usage.prompt_tokens,
          completionTokens: usage.completion_tokens,
          totalTokens: usage.total_tokens,
        } : null,
        createdAt: assistant.rows[0].created_at.toISOString(),
      },
    });
  });

  app.post<{ Params: { conversationId: string } }>('/api/v1/conversations/:conversationId/messages/stream', { preHandler: authenticate }, async (request, reply) => {
    if (!request.auth) return sendError(reply, 401, 'unauthorized');
    const params = z.object({ conversationId: z.string().uuid() }).safeParse(request.params);
    const body = conversationMessageCreateSchema.safeParse(request.body);
    if (!params.success || !body.success) return sendError(reply, 400, 'invalid_request');
    const conversationResult = await pool.query(
      `SELECT id, title, model, system_prompt
         FROM app_conversations
        WHERE id = $1 AND user_id = $2`,
      [params.data.conversationId, request.auth.userId],
    );
    const conversation = conversationResult.rows[0];
    if (!conversation) return sendError(reply, 404, 'conversation_not_found');
    if (!config.aiBaseUrl || !config.aiApiKey) return sendError(reply, 503, 'provider_not_configured');

    const model = body.data.model ?? conversation.model ?? 'default';
    const history = await pool.query<{ role: 'system' | 'user' | 'assistant'; content: string }>(
      `SELECT role, content
         FROM app_messages
        WHERE conversation_id = $1 AND user_id = $2
        ORDER BY created_at ASC, id ASC
        LIMIT 80`,
      [conversation.id, request.auth.userId],
    );
    const messages = [
      ...(conversation.system_prompt ? [{ role: 'system' as const, content: conversation.system_prompt }] : []),
      ...history.rows,
      { role: 'user' as const, content: body.data.content },
    ];

    await pool.query(
      `INSERT INTO app_messages (conversation_id, user_id, role, content, model)
       VALUES ($1, $2, 'user', $3, $4)`,
      [conversation.id, request.auth.userId, body.data.content, model],
    );

    let response: Response;
    try {
      response = await providerFetch(`${config.aiBaseUrl.replace(/\/+$/, '')}/chat/completions`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${config.aiApiKey}`,
          'content-type': 'application/json',
          accept: 'text/event-stream',
        },
        body: JSON.stringify({ model, messages, stream: true }),
        signal: AbortSignal.timeout(60_000),
      });
    } catch {
      return sendError(reply, 502, 'provider_unavailable');
    }
    if (!response.ok) {
      await response.body?.cancel();
      return sendError(reply, 502, 'provider_error');
    }
    if (!response.body) return sendError(reply, 502, 'invalid_provider_response');

    reply.hijack();
    reply.raw.writeHead(200, {
      'content-type': 'text/event-stream',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-request-id': request.id,
    });

    let assistantText = '';
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    const abort = () => {
      void reader.cancel();
    };
    request.raw.once('close', abort);
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data:')) continue;
          const data = line.slice(5).trim();
          if (!data || data === '[DONE]') continue;
          try {
            const chunk = JSON.parse(data) as {
              choices?: Array<{ delta?: { content?: string } }>;
              model?: string;
              usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
            };
            const delta = chunk.choices?.[0]?.delta?.content;
            if (delta) {
              assistantText += delta;
              reply.raw.write(`data: ${JSON.stringify({ type: 'delta', content: delta })}\n\n`);
            }
          } catch {
            continue;
          }
        }
      }
      if (assistantText) {
        await pool.query(
          `INSERT INTO app_messages (conversation_id, user_id, role, content, model)
           VALUES ($1, $2, 'assistant', $3, $4)`,
          [conversation.id, request.auth.userId, assistantText, model],
        );
        await pool.query(
          `UPDATE app_conversations
              SET model = COALESCE($2, model),
                  title = CASE WHEN title = 'New conversation' THEN LEFT($3, 200) ELSE title END,
                  updated_at = now()
            WHERE id = $1 AND user_id = $4`,
          [conversation.id, body.data.model ?? null, body.data.content, request.auth.userId],
        );
      }
      reply.raw.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
    } catch {
      reply.raw.write(`data: ${JSON.stringify({ type: 'error', error: 'provider_unavailable' })}\n\n`);
    } finally {
      request.raw.off('close', abort);
      reader.releaseLock();
      reply.raw.end();
    }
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
