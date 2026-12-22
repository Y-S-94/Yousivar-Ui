# API setup

The backend is a Fastify API gateway with PostgreSQL-backed accounts and sessions. Authenticated chat requests continue to use the existing OpenAI-compatible endpoint. It fails closed with `provider_not_configured` when provider credentials are absent.

1. Install Node.js 24 or newer and PostgreSQL 14 or newer.
2. In `backend/`, run `npm ci`.
3. Set `NODE_ENV` explicitly to `development`, `test`, or `production`, set `DATABASE_URL` in the backend process environment, then run `npm run build` and `npm run db:migrate`. The application refuses to start or run database maintenance if `NODE_ENV` is missing or invalid. Production database URLs must use `sslmode=verify-full` (and the database CA if the provider requires it).
4. For AI chat, set `AI_BASE_URL` to an HTTP(S) provider API root and `AI_API_KEY` in the backend process environment. Production requires an HTTPS provider URL. Never put the key in Android resources or source control.
5. Set `CORS_ORIGINS` to comma-separated exact origins when browser clients need access. Production origins must use HTTPS.
6. In production, terminate TLS at the ingress and set `TRUST_PROXY_CIDRS` to exact ingress proxy IPs/CIDRs. The API rejects production traffic that does not appear as HTTPS from a trusted proxy.
7. Optionally set `PORT` (default 8080), `HOST` (default 0.0.0.0), rate limits, and `REGISTRATION_ENABLED`. Registration defaults on in development/test and off in production; production requires an explicit `REGISTRATION_ENABLED=true` to open registration.
8. Run `npm start`; `/health` is liveness, `/ready` checks PostgreSQL, and chat is `POST /api/v1/ai/chat` with a bearer session.

Create an account with `POST /api/v1/auth/register`, sign in with `POST /api/v1/auth/login`, and pass the returned `accessToken` in the `Authorization: Bearer ...` header. `POST /api/v1/auth/logout` revokes the session. Keep the token in platform-protected client storage when a client is implemented.

Every response includes a server-generated UUID `X-Request-Id` for support/log correlation. Client-provided IDs are ignored.

Run backend integration tests only against a dedicated database whose name contains `test`, using `TEST_DATABASE_URL`; the suite refuses other database names. Run `npm test` after that variable points to the disposable test database.

Schedule `npm run sessions:cleanup` periodically to remove expired and revoked session rows. It keeps active sessions.

Rate limiting currently uses process-local memory. The Fastify rate-limit plugin offers an optional Redis store through `ioredis`, but this project does not configure or test Redis and does not claim shared limits. Before multi-replica deployment, add a protected Redis connection, define fail-closed behavior, and test limits across multiple API processes.

Before opening public registration, implement email ownership verification and account recovery using a real, verified mail provider, expiring single-use tokens stored as digests, anti-enumeration responses, rate limits, abuse monitoring, and recovery-triggered session revocation. No email delivery provider or credentials are configured here; no flow is mocked. Chat streaming and provider-specific adapters remain future work.
