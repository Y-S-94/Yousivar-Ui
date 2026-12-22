# API reference

**Status:** The endpoint reference and [`backend/openapi/openapi.yaml`](../backend/openapi/openapi.yaml) describe the current Fastify server only. Listed route behavior is **Implemented**; authentication, owner checks, production registration gating, request IDs and chat/provider behavior have integration coverage. `/ready` and some middleware failure branches are documented but do not yet have a dedicated route test. Tools, Functions, Admin, integrations, RBAC, streaming and conversation APIs are **Planned/Not Implemented** and intentionally absent from the OpenAPI paths.

Every response carries a server-generated UUID in `X-Request-Id`. Caller-supplied request IDs are ignored so untrusted clients cannot choose the correlation value used in logs.

## `GET /health`

Returns service status and product name. Use for process health only, not as a provider readiness check.

## `GET /ready`

Checks that PostgreSQL accepts a query. Returns `503 {"error":"service_unavailable"}` when the database is unavailable.

## Authentication

All authentication routes use JSON bodies and return strict JSON. Access tokens are opaque, 32-byte random bearer tokens. The API stores only their SHA-256 digests. Tokens expire after 30 days and logout revokes the current token.

### `POST /api/v1/auth/register`

Body: `{ "email": "person@example.com", "password": "at least 12 characters" }`.

Returns `201` with `{ "tokenType":"Bearer", "accessToken":"…", "expiresAt":"…", "user":{"id":"…","email":"…"} }`. Emails are normalized to lowercase. Passwords are stored as salted scrypt hashes; plaintext passwords are never written to the database.

Returns `403 {"error":"registration_closed"}` when `REGISTRATION_ENABLED=false`. Registration is enabled by default in development/test and disabled by default in production; enabling it in production requires an explicit `REGISTRATION_ENABLED=true` setting.

### `POST /api/v1/auth/login`

Accepts the same email and password fields. Returns the same session response as registration. Unknown email and incorrect password both return `401 {"error":"unauthorized"}`.

### `POST /api/v1/auth/logout`

Requires `Authorization: Bearer <accessToken>`. Revokes that session and returns `204`.

### `GET /api/v1/auth/me`

Requires a valid bearer token and returns the authenticated user's `{ "id", "email" }`.

### `GET /api/v1/users/:userId`

Requires a valid bearer token. Users can read only their own profile; another user's profile returns `404`.

## `POST /api/v1/ai/chat`

Requires `Authorization: Bearer <accessToken>`.

Body: `{ "model": "model-id", "messages": [{ "role": "user", "content": "..." }] }`. The body and each message reject unknown properties. Roles are restricted to `system`, `user`, and `assistant`; content length is capped at 30,000 characters; the list is capped at 80 messages; the HTTP body is capped at 2.5 MB. Requires `AI_BASE_URL` and `AI_API_KEY` in the backend environment. Provider responses are size limited and validated against the supported non-streaming chat-completion shape before returning. Streaming is not implemented yet.

## Rate limits and errors

The default process-local limit is 30 requests per IP per minute; registration and login are limited to 5 requests per IP per 15 minutes. Limits can be changed with `API_RATE_LIMIT`, `AUTH_RATE_LIMIT`, and `AUTH_RATE_WINDOW_MS`. Exceeding a limit returns `429 {"error":"rate_limited"}`. The repository currently uses the in-memory store. The Fastify plugin has an optional Redis integration requiring `ioredis`, but Redis is not configured or tested here; multi-replica deployments must not assume shared limits until it is implemented and integration-tested.

Run `npm run sessions:cleanup` periodically (for example, daily) to delete expired or revoked session rows. The command reports the number deleted and leaves non-revoked, unexpired sessions in place.

Other errors use a single `{"error":"..."}` shape. Internal database or provider details and credentials are not returned to clients.
