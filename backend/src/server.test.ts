import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { after, afterEach, before, beforeEach, describe, it } from 'node:test';
import type { FastifyInstance } from 'fastify';
import { Pool } from 'pg';
import type { AppConfig } from './config.js';
import { createApi } from './server.js';
import { cleanupInactiveSessions } from './sessions.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
if (!testDatabaseUrl) throw new Error('TEST_DATABASE_URL is required for backend integration tests');
const databaseName = decodeURIComponent(new URL(testDatabaseUrl).pathname.slice(1));
if (!/(^|[_-])test([_-]|$)/i.test(databaseName)) {
  throw new Error('TEST_DATABASE_URL must point to a database whose name contains "test"');
}

const testPool = new Pool({ connectionString: testDatabaseUrl });
const baseConfig: AppConfig = {
  nodeEnv: 'test',
  databaseUrl: testDatabaseUrl,
  corsOrigins: [],
  trustedProxyCidrs: [],
  requestLimit: 30,
  authLimit: 5,
  authWindowMs: 15 * 60 * 1000,
  featureFlags: { registrationEnabled: true },
};
let app: FastifyInstance;

before(async () => {
  const migration = await readFile(new URL('../migrations/001_auth.sql', import.meta.url), 'utf8');
  await testPool.query(migration);
});

beforeEach(async () => {
  await testPool.query('TRUNCATE app_sessions, app_users CASCADE');
  app = await createApi(baseConfig, { pool: testPool, logger: false });
});

afterEach(async () => {
  await app.close();
});

after(async () => {
  await testPool.end();
});

async function register(email: string, password = 'correct horse battery staple!'): Promise<{ user: { id: string; email: string }; accessToken: string }> {
  const response = await app.inject({
    method: 'POST',
    url: '/api/v1/auth/register',
    payload: { email, password },
  });
  assert.equal(response.statusCode, 201, response.body);
  return response.json();
}

describe('authentication and authorization', () => {
  it('returns a server-generated request ID and ignores caller-provided trace IDs', async () => {
    const response = await app.inject({ method: 'GET', url: '/health', headers: { 'x-request-id': 'client-controlled-id' } });
    assert.equal(response.statusCode, 200);
    const requestId = response.headers['x-request-id'];
    assert.equal(typeof requestId, 'string');
    assert.match(String(requestId), /^[0-9a-f-]{36}$/i);
    assert.notEqual(requestId, 'client-controlled-id');
  });

  it('blocks account registration when the feature flag is disabled', async () => {
    await app.close();
    app = await createApi({ ...baseConfig, featureFlags: { registrationEnabled: false } }, { pool: testPool, logger: false });
    const response = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/register',
      payload: { email: 'closed@example.test', password: 'a sufficiently long password' },
    });
    assert.equal(response.statusCode, 403);
    assert.deepEqual(response.json(), { error: 'registration_closed' });
    assert.equal((await testPool.query('SELECT id FROM app_users')).rowCount, 0);
  });

  it('registers users with salted scrypt hashes and stores only a session token digest', async () => {
    const result = await register('Alice@example.test');
    assert.match(result.accessToken, /^[A-Za-z0-9_-]{43}$/);
    assert.equal(result.user.email, 'alice@example.test');

    const row = await testPool.query<{ password_hash: string; token_hash: string }>(
      `SELECT u.password_hash, s.token_hash
         FROM app_users u JOIN app_sessions s ON s.user_id = u.id
        WHERE u.id = $1`,
      [result.user.id],
    );
    assert.equal(row.rows.length, 1);
    assert.match(row.rows[0].password_hash, /^scrypt\$32768\$8\$3\$/);
    assert.notEqual(row.rows[0].password_hash, 'correct horse battery staple!');
    assert.notEqual(row.rows[0].token_hash.trim(), result.accessToken);

    const me = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${result.accessToken}` } });
    assert.equal(me.statusCode, 200);
    assert.deepEqual(me.json(), result.user);
  });

  it('logs in, returns an opaque session and rejects wrong or unknown credentials uniformly', async () => {
    const user = await register('login@example.test');
    const login = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: user.user.email, password: 'correct horse battery staple!' } });
    assert.equal(login.statusCode, 200, login.body);
    assert.notEqual(login.json().accessToken, user.accessToken);

    const wrongPassword = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: user.user.email, password: 'a different password' } });
    const unknownUser = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { email: 'unknown@example.test', password: 'a different password' } });
    assert.equal(wrongPassword.statusCode, 401);
    assert.equal(unknownUser.statusCode, 401);
    assert.deepEqual(wrongPassword.json(), unknownUser.json());
  });

  it('revokes a session on logout and rejects it afterward', async () => {
    const user = await register('logout@example.test');
    const headers = { authorization: `Bearer ${user.accessToken}` };
    const logout = await app.inject({ method: 'POST', url: '/api/v1/auth/logout', headers });
    assert.equal(logout.statusCode, 204);

    const me = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers });
    assert.equal(me.statusCode, 401);
    assert.deepEqual(me.json(), { error: 'unauthorized' });
  });

  it('cleans expired and revoked sessions while retaining active sessions', async () => {
    const active = await register('cleanup-active@example.test');
    const expired = await register('cleanup-expired@example.test');
    const revoked = await register('cleanup-revoked@example.test');
    await testPool.query("UPDATE app_sessions SET expires_at = now() - interval '1 second' WHERE user_id = $1", [expired.user.id]);
    await testPool.query('UPDATE app_sessions SET revoked_at = now() WHERE user_id = $1', [revoked.user.id]);

    const deleted = await cleanupInactiveSessions(testPool);
    const remaining = await testPool.query<{ user_id: string }>('SELECT user_id FROM app_sessions');
    assert.equal(deleted, 2);
    assert.deepEqual(remaining.rows.map((row) => row.user_id), [active.user.id]);
    const activeSession = await app.inject({
      method: 'GET',
      url: '/api/v1/auth/me',
      headers: { authorization: `Bearer ${active.accessToken}` },
    });
    assert.equal(activeSession.statusCode, 200);
  });

  it('rejects missing, malformed and expired session tokens', async () => {
    const user = await register('expired@example.test');
    const noToken = await app.inject({ method: 'GET', url: '/api/v1/auth/me' });
    const malformed = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: 'Bearer short' } });
    await testPool.query('UPDATE app_sessions SET expires_at = now() - interval \'1 second\' WHERE user_id = $1', [user.user.id]);
    const expired = await app.inject({ method: 'GET', url: '/api/v1/auth/me', headers: { authorization: `Bearer ${user.accessToken}` } });
    assert.equal(noToken.statusCode, 401);
    assert.equal(malformed.statusCode, 401);
    assert.equal(expired.statusCode, 401);
  });

  it('returns only the authenticated owner and hides another user profile', async () => {
    const alice = await register('alice-owner@example.test');
    const bob = await register('bob-owner@example.test');
    const own = await app.inject({
      method: 'GET',
      url: `/api/v1/users/${alice.user.id}`,
      headers: { authorization: `Bearer ${alice.accessToken}` },
    });
    const other = await app.inject({
      method: 'GET',
      url: `/api/v1/users/${alice.user.id}`,
      headers: { authorization: `Bearer ${bob.accessToken}` },
    });
    assert.equal(own.statusCode, 200);
    assert.deepEqual(own.json(), alice.user);
    assert.equal(other.statusCode, 404);
    assert.deepEqual(other.json(), { error: 'not_found' });
  });

  it('requires authentication for the existing chat endpoint and strictly validates its body', async () => {
    const payload = { model: 'test-model', messages: [{ role: 'user', content: 'hello' }] };
    const anonymous = await app.inject({ method: 'POST', url: '/api/v1/ai/chat', payload });
    assert.equal(anonymous.statusCode, 401);

    const user = await register('chat-auth@example.test');
    const headers = { authorization: `Bearer ${user.accessToken}` };
    const extraField = await app.inject({ method: 'POST', url: '/api/v1/ai/chat', headers, payload: { ...payload, stream: true } });
    const noProvider = await app.inject({ method: 'POST', url: '/api/v1/ai/chat', headers, payload });
    assert.equal(extraField.statusCode, 400);
    assert.equal(noProvider.statusCode, 503);
    assert.deepEqual(noProvider.json(), { error: 'provider_not_configured' });
  });

  it('validates OpenAI-compatible provider output before returning it', async () => {
    const user = await register('provider-shape@example.test');
    const providerKey = randomBytes(32).toString('base64url');
    const providerConfig = { ...baseConfig, aiBaseUrl: 'https://provider.example.test/v1', aiApiKey: providerKey };
    const validResponse = {
      id: 'chatcmpl-test',
      object: 'chat.completion',
      created: 1_797_965_000,
      model: 'test-model',
      choices: [{ index: 0, message: { role: 'assistant', content: 'hello' }, finish_reason: 'stop' }],
      system_fingerprint: 'fp_test123',
      service_tier: 'default',
      usage: {
        prompt_tokens: 10,
        completion_tokens: 2,
        total_tokens: 12,
        prompt_tokens_details: { cached_tokens: 4, audio_tokens: 0 },
        completion_tokens_details: { reasoning_tokens: 1, audio_tokens: 0, accepted_prediction_tokens: 0, rejected_prediction_tokens: 0 },
      },
    };
    await app.close();
    app = await createApi(providerConfig, {
      pool: testPool,
      logger: false,
      fetchImpl: async (_input, init) => {
        assert.equal(new Headers(init?.headers).get('authorization'), `Bearer ${providerKey}`);
        return new Response(JSON.stringify(validResponse), { headers: { 'content-type': 'application/json' } });
      },
    });
    const valid = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/chat',
      headers: { authorization: `Bearer ${user.accessToken}` },
      payload: { model: 'test-model', messages: [{ role: 'user', content: 'hello' }] },
    });
    assert.equal(valid.statusCode, 200, valid.body);
    assert.deepEqual(valid.json(), validResponse);

    await app.close();
    app = await createApi(providerConfig, {
      pool: testPool,
      logger: false,
      fetchImpl: async () => new Response(JSON.stringify({ ...validResponse, unexpected: 'must not pass' })),
    });
    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/chat',
      headers: { authorization: `Bearer ${user.accessToken}` },
      payload: { model: 'test-model', messages: [{ role: 'user', content: 'hello' }] },
    });
    assert.equal(invalid.statusCode, 502);
    assert.deepEqual(invalid.json(), { error: 'invalid_provider_response' });

    await app.close();
    app = await createApi(providerConfig, {
      pool: testPool,
      logger: false,
      fetchImpl: async () => new Response(JSON.stringify({
        ...validResponse,
        usage: { ...validResponse.usage, prompt_tokens_details: { cached_tokens: 'four' } },
      })),
    });
    const malformed = await app.inject({
      method: 'POST',
      url: '/api/v1/ai/chat',
      headers: { authorization: `Bearer ${user.accessToken}` },
      payload: { model: 'test-model', messages: [{ role: 'user', content: 'hello' }] },
    });
    assert.equal(malformed.statusCode, 502);
    assert.deepEqual(malformed.json(), { error: 'invalid_provider_response' });
  });

  it('rate limits login attempts', async () => {
    await app.close();
    app = await createApi({ ...baseConfig, authLimit: 1 }, { pool: testPool, logger: false });
    const payload = { email: 'missing@example.test', password: 'password supplied by test' };
    const first = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload });
    const second = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload });
    assert.equal(first.statusCode, 401);
    assert.equal(second.statusCode, 429);
    assert.deepEqual(second.json(), { error: 'rate_limited' });
  });

  it('uses exact configured CORS origins and rejects unknown origins in the browser response', async () => {
    await app.close();
    app = await createApi({ ...baseConfig, corsOrigins: ['https://client.example.test'] }, { pool: testPool, logger: false });
    const allowed = await app.inject({
      method: 'OPTIONS',
      url: '/api/v1/auth/login',
      headers: {
        origin: 'https://client.example.test',
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'authorization,content-type',
      },
    });
    const denied = await app.inject({ method: 'GET', url: '/health', headers: { origin: 'https://attacker.example.test' } });
    assert.equal(allowed.headers['access-control-allow-origin'], 'https://client.example.test');
    assert.equal(allowed.headers['access-control-allow-credentials'], undefined);
    assert.equal(denied.headers['access-control-allow-origin'], undefined);
  });

  it('rejects production requests that did not arrive over the trusted HTTPS ingress', async () => {
    await app.close();
    app = await createApi({ ...baseConfig, nodeEnv: 'production', trustedProxyCidrs: ['127.0.0.1'] }, { pool: testPool, logger: false });
    const response = await app.inject({ method: 'GET', url: '/health' });
    const throughTrustedTlsIngress = await app.inject({ method: 'GET', url: '/health', headers: { 'x-forwarded-proto': 'https' } });
    assert.equal(response.statusCode, 426);
    assert.deepEqual(response.json(), { error: 'https_required' });
    assert.equal(throughTrustedTlsIngress.statusCode, 200);
  });

  it('rejects extra registration fields and short passwords', async () => {
    const extra = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { email: 'strict@example.test', password: 'long enough password', role: 'admin' } });
    const short = await app.inject({ method: 'POST', url: '/api/v1/auth/register', payload: { email: 'short@example.test', password: 'short' } });
    assert.equal(extra.statusCode, 400);
    assert.equal(short.statusCode, 400);
    assert.equal((await testPool.query('SELECT id FROM app_users')).rowCount, 0);
  });
});
