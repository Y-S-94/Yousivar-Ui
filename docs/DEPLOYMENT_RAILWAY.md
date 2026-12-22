# Railway deployment and integration

## Current status

YOUSIVAR–Ω has no Railway project, service, deployment manifest, Railway connector or verified Railway deployment. This file describes a possible target and records the official API entry points for future integration; it is not evidence that a deployment or connector works.

## Official Railway API surface checked 2026-12-22

Railway documents a public GraphQL API at `https://backboard.railway.com/graphql/v2`, including project, environment, service, deployment and log operations. Its documented authentication choices include account, workspace and project tokens, plus OAuth for user-granted access. Railway Login uses OAuth 2.0 Authorization Code with OpenID Connect; the current docs publish discovery at `https://backboard.railway.com/oauth/.well-known/openid-configuration`. Project tokens use a different `Project-Access-Token` header; account/workspace/OAuth use bearer authorization. Never assume these credentials are interchangeable.

Official references: [Public API](https://docs.railway.com/integrations/api), [API Cookbook](https://docs.railway.com/integrations/api/api-cookbook), [Railway Integrations](https://docs.railway.com/integrations), [Login with Railway](https://docs.railway.com/integrations/oauth), [Login and Tokens](https://docs.railway.com/integrations/oauth/login-and-tokens).

These docs establish documented entry points, not a completed integration. Before coding, inspect the current GraphQL schema and scopes for each required operation, confirm consent and write permissions, and test against an authorized disposable Railway project. Do not copy undocumented dashboard queries as a stable contract.

## Proposed deployment topology (planned)

| Railway service | Intended role | Status |
|---|---|---|
| Backend | Fastify REST/SSE service, health `/health`, readiness `/ready` | Not deployed; process can be configured with Node.js and PostgreSQL |
| PostgreSQL | Durable application data | Required by the current Backend; provision and back up separately |
| Redis | Shared rate limiter/queue only after code and multi-process test | Not configured or supported in current Backend |
| Worker | Background tasks | Not implemented |
| Sandbox | Isolated Python/Shell runtime | Not implemented; do not run code in Backend |
| Admin web | Separate privileged client | Not implemented |

The Backend production config requires trusted TLS ingress CIDRs and a PostgreSQL URL with `sslmode=verify-full`. Configure Railway health checks for `/health` or `/ready` according to whether database readiness is required; no Railway health-check configuration is committed. Run migrations as a controlled deployment step, not on each request.

## Planned Railway connector controls

- Prefer Login with Railway OAuth for acting on a user's resources; request only reviewed scopes. Use a project token only for an explicitly selected project/environment and the documented header.
- Store refresh/access credentials only server-side, encrypted at rest with operator key management, and never expose secret environment variable values to Admin or Android.
- Read-only project/environment/service/deployment/log viewing is a separate grant from deployment or variable mutations. Deployment, restart, variable changes and other writes require a named target, preview and explicit administrator approval.
- Use the current GraphQL schema, pagination, provider error handling, timeouts and audit records. Do not assume all mutations have stable names or semantics without checking the published schema.
- Test token expiry/revocation, missing scopes, cross-project access denial, pagination, GraphQL partial errors, deployment failure, sensitive-log redaction and write confirmation against a real authorized test project.

## Cost and secrets

Railway plan/service usage may incur charges. This repository contains no Railway token or account credentials. Never commit `RAILWAY_TOKEN`, OAuth client secrets, database URLs with credentials, or service environment values.
