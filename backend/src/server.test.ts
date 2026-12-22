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
  for (const file of ['001_auth.sql', '002_conversations.sql', '003_tools.sql', '004_message_management.sql', '005_providers_roles.sql', '006_knowledge_base.sql', '007_agents_sandbox_integrations.sql']) {
    const migration = await readFile(new URL(`../migrations/${file}`, import.meta.url), 'utf8');
    await testPool.query(migration);
  }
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

  it('creates, lists, updates, searches and deletes owned conversations', async () => {
    const alice = await register('conversations@example.test');
    const bob = await register('conversations-bob@example.test');
    const headers = { authorization: `Bearer ${alice.accessToken}` };
    const bobHeaders = { authorization: `Bearer ${bob.accessToken}` };
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/conversations',
      headers,
      payload: { title: 'Architecture notes', model: 'test-model', systemPrompt: 'Be concise.' },
    });
    assert.equal(created.statusCode, 201);
    const conversation = created.json();
    assert.equal(conversation.title, 'Architecture notes');

    const list = await app.inject({ method: 'GET', url: '/api/v1/conversations?search=architecture', headers });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().conversations.length, 1);
    assert.equal(list.json().conversations[0].id, conversation.id);

    const otherUserList = await app.inject({ method: 'GET', url: '/api/v1/conversations', headers: bobHeaders });
    assert.equal(otherUserList.statusCode, 200);
    assert.equal(otherUserList.json().conversations.length, 0);

    const detail = await app.inject({ method: 'GET', url: `/api/v1/conversations/${conversation.id}`, headers });
    assert.equal(detail.statusCode, 200);
    assert.deepEqual(detail.json().messages, []);

    const updated = await app.inject({
      method: 'PATCH',
      url: `/api/v1/conversations/${conversation.id}`,
      headers,
      payload: { title: 'Renamed notes' },
    });
    assert.equal(updated.statusCode, 200);
    assert.equal(updated.json().title, 'Renamed notes');

    const deletedByBob = await app.inject({
      method: 'DELETE',
      url: `/api/v1/conversations/${conversation.id}`,
      headers: bobHeaders,
    });
    assert.equal(deletedByBob.statusCode, 404);
    const deleted = await app.inject({
      method: 'DELETE',
      url: `/api/v1/conversations/${conversation.id}`,
      headers,
    });
    assert.equal(deleted.statusCode, 204);
  });

  it('persists user and assistant messages in a verified provider call', async () => {
    const user = await register('conversation-message@example.test');
    const headers = { authorization: `Bearer ${user.accessToken}` };
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/conversations',
      headers,
      payload: { model: 'test-model' },
    });
    const conversationId = created.json().id;
    await app.close();
    app = await createApi({
      ...baseConfig,
      aiBaseUrl: 'https://provider.example.test/v1',
      aiApiKey: 'test-provider-key',
    }, {
      pool: testPool,
      logger: false,
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body));
        assert.equal(body.stream, false);
        assert.equal(body.messages.at(-1).content, 'Explain PostgreSQL indexes.');
        return new Response(JSON.stringify({
          id: 'chatcmpl-conversation',
          object: 'chat.completion',
          created: 1_797_965_000,
          model: 'test-model',
          choices: [{ index: 0, message: { role: 'assistant', content: 'Use indexed columns carefully.' }, finish_reason: 'stop' }],
          usage: { prompt_tokens: 12, completion_tokens: 7, total_tokens: 19 },
        }));
      },
    });
    const sent = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conversationId}/messages`,
      headers,
      payload: { content: 'Explain PostgreSQL indexes.' },
    });
    assert.equal(sent.statusCode, 200, sent.body);
    assert.equal(sent.json().assistantMessage.content, 'Use indexed columns carefully.');

    const detail = await app.inject({
      method: 'GET',
      url: `/api/v1/conversations/${conversationId}`,
      headers,
    });
    assert.equal(detail.statusCode, 200);
    assert.equal(detail.json().messages.length, 2);
    assert.deepEqual(detail.json().messages.map((message: { role: string }) => message.role), ['user', 'assistant']);
  });

  it('edits and deletes only owned user messages and regenerates owned assistant messages', async () => {
    const user = await register('message-management@example.test');
    const bob = await register('message-management-bob@example.test');
    const headers = { authorization: `Bearer ${user.accessToken}` };
    const bobHeaders = { authorization: `Bearer ${bob.accessToken}` };
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/conversations',
      headers,
      payload: { model: 'test-model' },
    });
    const conversationId = created.json().id;
    await app.close();
    app = await createApi({
      ...baseConfig,
      aiBaseUrl: 'https://provider.example.test/v1',
      aiApiKey: 'test-provider-key',
    }, {
      pool: testPool,
      logger: false,
      fetchImpl: async () => new Response(JSON.stringify({
        id: 'chatcmpl-regenerate',
        object: 'chat.completion',
        created: 1_797_965_000,
        model: 'test-model',
        choices: [{ index: 0, message: { role: 'assistant', content: 'Regenerated answer.' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 8, completion_tokens: 3, total_tokens: 11 },
      })),
    });
    const sent = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conversationId}/messages`,
      headers,
      payload: { content: 'Original question.' },
    });
    assert.equal(sent.statusCode, 200, sent.body);
    const detail = await app.inject({ method: 'GET', url: `/api/v1/conversations/${conversationId}`, headers });
    const messages = detail.json().messages;
    const userMessage = messages.find((message: { role: string }) => message.role === 'user');
    const assistantMessage = messages.find((message: { role: string }) => message.role === 'assistant');

    const edited = await app.inject({
      method: 'PATCH',
      url: `/api/v1/conversations/${conversationId}/messages/${userMessage.id}`,
      headers,
      payload: { content: 'Edited question.' },
    });
    assert.equal(edited.statusCode, 200, edited.body);
    assert.equal(edited.json().content, 'Edited question.');

    const forbidden = await app.inject({
      method: 'PATCH',
      url: `/api/v1/conversations/${conversationId}/messages/${userMessage.id}`,
      headers: bobHeaders,
      payload: { content: 'Not allowed.' },
    });
    assert.equal(forbidden.statusCode, 404);

    const regenerated = await app.inject({
      method: 'POST',
      url: `/api/v1/conversations/${conversationId}/messages/${assistantMessage.id}/regenerate`,
      headers,
    });
    assert.equal(regenerated.statusCode, 200);
    assert.equal(regenerated.json().content, 'Regenerated answer.');

    const deleted = await app.inject({
      method: 'DELETE',
      url: `/api/v1/conversations/${conversationId}/messages/${userMessage.id}`,
      headers,
    });
    assert.equal(deleted.statusCode, 204);
  });

  it('creates, indexes and retrieves owner-isolated knowledge base chunks', async () => {
    const user = await register('rag@example.test');
    const bob = await register('rag-bob@example.test');
    const headers = { authorization: `Bearer ${user.accessToken}` };
    const bobHeaders = { authorization: `Bearer ${bob.accessToken}` };
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/knowledge-bases',
      headers,
      payload: { name: 'PostgreSQL notes', description: 'Database reference' },
    });
    assert.equal(created.statusCode, 201);
    const knowledgeBaseId = created.json().id;
    const indexed = await app.inject({
      method: 'POST',
      url: `/api/v1/knowledge-bases/${knowledgeBaseId}/documents`,
      headers,
      payload: {
        name: 'indexes.txt',
        mimeType: 'text/plain',
        content: 'PostgreSQL indexes improve lookup performance. Avoid unnecessary indexes.',
      },
    });
    assert.equal(indexed.statusCode, 201, indexed.body);
    assert.equal(indexed.json().status, 'indexed');
    assert.equal(indexed.json().chunkCount, 1);
    const found = await app.inject({
      method: 'POST',
      url: `/api/v1/knowledge-bases/${knowledgeBaseId}/search`,
      headers,
      payload: { query: 'PostgreSQL indexes', limit: 5 },
    });
    assert.equal(found.statusCode, 200);
    assert.equal(found.json().results.length, 1);
    assert.match(found.json().results[0].content, /PostgreSQL indexes/);
    const forbidden = await app.inject({
      method: 'POST',
      url: `/api/v1/knowledge-bases/${knowledgeBaseId}/search`,
      headers: bobHeaders,
      payload: { query: 'PostgreSQL' },
    });
    assert.equal(forbidden.statusCode, 404);
  });

  it('creates bounded agents and blocks sandbox execution without an isolated worker', async () => {
    const user = await register('agent-sandbox@example.test');
    const headers = { authorization: `Bearer ${user.accessToken}` };
    const agent = await app.inject({
      method: 'POST',
      url: '/api/v1/agents',
      headers,
      payload: { name: 'Research Agent', instructions: 'Be concise and cite sources.', maxIterations: 3 },
    });
    assert.equal(agent.statusCode, 201);
    assert.equal(agent.json().maxIterations, 3);
    const agentList = await app.inject({ method: 'GET', url: '/api/v1/agents', headers });
    assert.equal(agentList.statusCode, 200);
    assert.equal(agentList.json().agents.length, 1);

    const workspace = await app.inject({
      method: 'POST',
      url: '/api/v1/sandbox/workspaces',
      headers,
      payload: { name: 'isolated-project' },
    });
    assert.equal(workspace.statusCode, 201);
    assert.equal(workspace.json().liveExecution, false);
    const execution = await app.inject({
      method: 'POST',
      url: `/api/v1/sandbox/workspaces/${workspace.json().id}/execute`,
      headers,
      payload: { command: 'echo test' },
    });
    assert.equal(execution.statusCode, 202);
    assert.equal(execution.json().status, 'BLOCKED');

    const integrations = await app.inject({ method: 'GET', url: '/api/v1/integrations', headers });
    assert.equal(integrations.statusCode, 200);
    assert.ok(integrations.json().integrations.length >= 17);
    assert.ok(integrations.json().integrations.every((item: { status: string }) => item.status === 'requires_configuration'));
  });

  it('stores provider credentials encrypted and hides them from administrator responses', async () => {
    const admin = await register('provider-admin@example.test');
    await testPool.query("UPDATE app_users SET role = 'administrator' WHERE id = $1", [admin.user.id]);
    const login = await app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      payload: { email: 'provider-admin@example.test', password: 'correct horse battery staple!' },
    });
    const headers = { authorization: `Bearer ${login.json().accessToken}` };
    const originalKey = process.env.CREDENTIAL_ENCRYPTION_KEY;
    process.env.CREDENTIAL_ENCRYPTION_KEY = 'test-credential-key-that-is-not-a-secret';
    try {
      const created = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/providers',
        headers,
        payload: {
          id: 'openai-test',
          name: 'OpenAI Test',
          kind: 'openai-compatible',
          baseUrl: 'https://provider.example.test/v1',
          apiKey: 'sk-never-return-this-value',
          enabled: true,
        },
      });
      assert.equal(created.statusCode, 201, created.body);
      assert.equal(created.json().credentialConfigured, true);
      assert.equal(JSON.stringify(created.json()).includes('sk-never-return-this-value'), false);
      const row = await testPool.query<{ credential_ciphertext: string }>(
        'SELECT credential_ciphertext FROM app_providers WHERE id = $1',
        ['openai-test'],
      );
      assert.equal(row.rows[0].credential_ciphertext.includes('sk-never-return-this-value'), false);
      const list = await app.inject({ method: 'GET', url: '/api/v1/admin/providers', headers });
      assert.equal(list.statusCode, 200);
      assert.equal(list.json().providers[0].credentialConfigured, true);
      const health = await app.inject({
        method: 'POST',
        url: '/api/v1/admin/providers/openai-test/health',
        headers,
      });
      assert.equal(health.statusCode, 200);
      assert.equal(health.json().status, 'configured');
    } finally {
      if (originalKey === undefined) delete process.env.CREDENTIAL_ENCRYPTION_KEY;
      else process.env.CREDENTIAL_ENCRYPTION_KEY = originalKey;
    }
  });

  it('registers only real tools and executes bounded calculator and JSON handlers', async () => {
    const user = await register('tools@example.test');
    const headers = { authorization: `Bearer ${user.accessToken}` };
    const list = await app.inject({ method: 'GET', url: '/api/v1/tools', headers });
    assert.equal(list.statusCode, 200);
    assert.equal(list.json().tools.length, 3);
    assert.deepEqual(list.json().tools.map((tool: { id: string }) => tool.id).sort(), ['calculator', 'date-time', 'json-processing']);

    const calculation = await app.inject({
      method: 'POST',
      url: '/api/v1/tools/calculator/execute',
      headers,
      payload: { expression: '12 * 3 + 4' },
    });
    assert.equal(calculation.statusCode, 200);
    assert.equal(calculation.json().output.result, 40);

    const json = await app.inject({
      method: 'POST',
      url: '/api/v1/tools/json-processing/execute',
      headers,
      payload: { text: '{"b":2,"a":1}', operation: 'pretty' },
    });
    assert.equal(json.statusCode, 200);
    assert.equal(json.json().output.valid, true);

    const invalid = await app.inject({
      method: 'POST',
      url: '/api/v1/tools/calculator/execute',
      headers,
      payload: { expression: 'process.exit(1)' },
    });
    assert.equal(invalid.statusCode, 400);
    assert.deepEqual(invalid.json(), { error: 'invalid_tool_input' });
  });
});
