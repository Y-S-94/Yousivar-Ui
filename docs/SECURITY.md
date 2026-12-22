# Security notes

## Current protections

- No AI provider key is bundled in Android source or resources.
- Backend routes use strict Zod input and output validation, a 2.5 MB request/response bound, and process-local rate limits.
- Registration and login use asynchronous scrypt (`N=32768`, `r=8`, `p=3`) with a unique 16-byte salt. Password plaintext is never persisted.
- Sessions use 32-byte cryptographically random bearer tokens. PostgreSQL stores only SHA-256 token digests, with 30-day expiry and revocation on logout. `npm run sessions:cleanup` removes expired and revoked rows; schedule it periodically (for example, daily) through the deployment scheduler.
- Authenticated routes derive identity from the server-verified session. Profile lookup includes an owner check; chat requests require a valid session.
- Production account registration is disabled by default. It is enabled only with the explicit `REGISTRATION_ENABLED=true` feature flag; development/test retain registration by default. This gate does not replace email verification or abuse controls.
- Every HTTP response has a server-generated UUID `X-Request-Id`; caller-supplied correlation IDs are ignored.
- Authorization and cookie headers are redacted. Security events record event type, request ID, and user ID on successful actions, without logging passwords, bearer tokens, or message bodies.
- CORS allows only exact configured origins and does not enable credential cookies.
- Production startup requires trusted proxy CIDRs and rejects requests that do not arrive as HTTPS through the configured TLS ingress. AI provider base URLs must use HTTPS in production.
- `NODE_ENV` must be explicitly set to `development`, `test`, or `production`; missing or invalid values fail startup and database maintenance rather than silently selecting weaker development settings.
- Android requests only the Internet permission.
- Local chat state is volatile and is not represented as encrypted or backed up storage.

## Threat model and gaps

PostgreSQL is required and must be provisioned and backed up by the operator. `NODE_ENV`, `DATABASE_URL` and `AI_API_KEY` belong in protected process configuration; `.env` is for local development and is ignored by Git. Set `NODE_ENV=production` in production and run `npm run build` followed by `npm run db:migrate` as a deployment step.

TLS terminates at the ingress. Set `TRUST_PROXY_CIDRS` to the exact proxy addresses or CIDRs; do not trust all forwarded headers. Production also requires `DATABASE_URL` with `sslmode=verify-full`, plus the database CA where needed. Configure `CORS_ORIGINS` with exact HTTPS origins. The current rate-limit store is in memory and applies per process. `@fastify/rate-limit` documents an optional Redis store that uses `ioredis`, but this repository does not configure or test it. Do not run multiple API replicas expecting shared limits until a Redis client, protected `REDIS_URL`, failure policy, and multi-instance integration test are added.

Do not open public registration until email ownership verification and account recovery are implemented with expiring single-use tokens stored as digests, a real verified mail delivery provider, rate limits and anti-enumeration responses, recovery-triggered session revocation, abuse monitoring, and operational support procedures. No mail provider or credentials are configured by this project, and no email flow is simulated.

The backend currently persists accounts and sessions only. It does not persist chat messages. Any future user-owned tables must carry a `user_id` foreign key and every query must scope by the authenticated session's user ID. No arbitrary downloaded code is executed by the app.
