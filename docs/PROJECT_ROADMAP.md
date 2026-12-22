# Project roadmap

Status meanings: **Implemented** means present in source; **Tested** means covered by a named passing check; **Requires Configuration** means code exists but cannot work until an operator supplies real services/credentials; **Planned** means design only; **Not Implemented** means no execution path exists.

## Baseline

- Android Kotlin/Compose foundation: **Implemented**; local Compose state only. Gradle currently reports `testDebugUnitTest NO-SOURCE`.
- Android authentication/API foundation: **Partially Implemented**; typed Retrofit/Moshi client, encrypted bearer-session storage, login/register UI, conversation and tool views exist. SSE consumption and Compose tests remain.
- Persistent conversations: **Implemented** and integration tested; OpenAPI/Android integration added.
- Real bounded tools: calculator, JSON processing and date/time are **Implemented** and integration tested. Most catalog categories remain **Not Implemented**.
- Backend Fastify authentication, PostgreSQL sessions, owner profile, non-streaming chat gateway: **Implemented** and integration tested (see `PROJECT_STATUS.md`). Provider access **Requires Configuration**.
- AI streaming, tools/functions, RBAC/admin, integrations, sandbox, RAG, voice, and Android API client: **Not Implemented**.
- Redis shared rate limiting: **Not Implemented**. Current limits are process-local.

## Ordered delivery

| Stage | Scope | Exit checks | Dependencies |
|---|---|---|---|
| 1 | Preserve and publish the current authenticated Backend baseline | Clean Git state, Backend and Android checks pass, remote commit verified | Complete: `018ecff` |
| 2 | Architecture and API contracts | OpenAPI matches live routes; implementation statuses agree across docs; docs and schema lint pass | Complete: OpenAPI lint, exact route-set comparison, local Markdown link check, and `git diff --check` passed |
| 3 | Tools Registry | Versioned tool metadata, JSON Schema validation, authorization policy, registry and execution tests; no tool labelled active until an adapter is tested | Stage 2 |
| 4 | Functions Runtime | Explicit Filter/Pipe/Action contracts, ordering, cancellation, failure policy and tests | Stage 3 |
| 5 | Developer Console and isolated execution | Separate Worker/sandbox threat model, isolation/resource tests, no host/Docker socket, secret-safe logs | Sandbox/deployment feasibility decision |
| 6 | Admin Dashboard and RBAC | Separate web client; server-enforced roles/groups, audit events, negative authorization tests | Stage 2 contracts, Stage 3 registry |
| 7 | GitHub integration | OAuth/GitHub App least scope, read flows, write actions behind user approval, webhook signature and replay tests | Integration framework and audit |
| 8 | Railway integration | Official API/OAuth schema verified at implementation time; scoped credential lifecycle; tests against real authorized project or clearly bounded fixtures | Integration framework; approval UX |
| 9 | Other external integrations | Connector contract, real connection tests, scopes, secret handling, revoke and audit behavior | Stage 3 and integration framework |
| 10 | Android API integration | Generated/typed client, account and chat states, secure token storage, RTL/LTR, network and failure tests | Stable API and auth lifecycle |
| 11 | RAG, artifacts and voice | User-scoped retrieval, file limits, isolated previews, privacy and provider tests | Worker, storage, permissions, Android client |
| 12 | Full verification and deployment | Security, integration, load/failure, Android, migration, CI and deployment checks pass; status docs updated | Earlier stages |

## Stage 2: architecture and contract work plan

This stage does not add executable features.

1. Record current Android and Backend boundaries in `ARCHITECTURE.md`.
2. Keep `backend/openapi/openapi.yaml` limited to live routes; planned routes belong in roadmap prose, not OpenAPI `paths`.
3. Add guides for tool/function/admin/integration/terminal concepts with status and threat boundaries.
4. Document Railway's official GraphQL and OAuth entry points without claiming this project is connected.
5. Cross-check README, API docs, architecture, security, and status claims against source and tests.
6. Parse/lint OpenAPI and run `git diff --check`; do not start tool, shell, dashboard, integration, or Android-client implementation.

## Change acceptance

Each later stage must identify exact files, migration effects, permission model, real service requirements, rollback/compatibility implications, tests, and measurable exit checks before implementation. Keep the last passing state in Git; do not combine unrelated stages into one change set.
