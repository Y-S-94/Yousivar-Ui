# Architecture and implementation status

This document separates the current implementation from the proposed platform architecture. A proposed component or contract is not an implemented feature.

## Current repository

| Component | Implemented | Not implemented |
|---|---|---|
| Android | Kotlin, Jetpack Compose, one `MainActivity`, local navigation, Arabic/English direction switch, local chat draft/messages, searchable static tool catalog | Backend client, login UI, account/session storage, real AI chat, streaming, saved conversations, Room entities/DAOs/migrations, real tool execution |
| Backend | Fastify 5 + TypeScript, PostgreSQL accounts/sessions, register/login/logout/me, owner-scoped profile read, authenticated non-streaming `/api/v1/ai/chat`, configured OpenAI-compatible request, validation, in-process rate limits | RBAC, admin API, conversation persistence, streaming, tools/functions APIs, provider selection/fallback, integration APIs, Redis store |
| Admin web | None | Separate dashboard, users/groups, model/tool/function/integration management, audit and monitoring UI |
| Worker/sandbox | None | Queue worker, Python/shell execution, isolated runtime, files, resource enforcement |

The Android tool cards are catalogue UI only. Chat sends messages into in-memory Compose state and does not call the Backend. The UI has Arabic/English copy and runtime RTL direction switching; theme state is local and the rendered palette remains dark even when the settings switch changes. Android uses the established Kotlin/Compose stack; this plan does not replace it.

Backend integration coverage is described in `PROJECT_STATUS.md`; Android currently has no unit test cases (`testDebugUnitTest` is `NO-SOURCE`). “Implemented” in the table describes source behavior and does not imply every path has an automated test.

## Target architecture (planned)

```text
Android Compose client ─┐
Admin web client ───────┼── HTTPS REST / SSE ── Fastify API (business rules, auth, RBAC)
                        │                          ├── PostgreSQL (system of record)
                        │                          ├── provider adapters (AI/media)
                        │                          ├── integration adapters (scoped credentials)
                        │                          └── job hand-off ── Worker service
                        │                                                └── isolated sandbox providers
                        └── OpenAPI contract + generated client types
```

### Ownership boundaries

- **Android (`app/`)** owns presentation and local interaction state. It calls server contracts and does not own authorization, secrets, provider routing, or execution policy.
- **Fastify (`backend/`)** owns authentication, server-side authorization, validation, quotas, business rules, provider orchestration, audit events, and API compatibility.
- **PostgreSQL** owns durable application records and relationships. User-owned tables include `user_id` foreign keys and server queries scope to the authenticated identity.
- **Admin web (`admin/`, planned)** is a client only. Admin roles and every privileged action are checked by the Backend.
- **Worker (`worker/`, planned)** handles queued work that should not occupy API request handlers. It receives scoped job data, not unrestricted host credentials.
- **Sandbox boundary (`sandbox/`, design pending)** is an external process/service with no host filesystem, Docker socket, root, or inherited API secrets. No shell/Python execution is allowed in the Fastify process. Concrete sandbox technology and deployment feasibility must be reviewed before code is written.

### Contracts and shared logic

`backend/openapi/openapi.yaml` is the contract for routes that exist today. It is not a declaration that future routes are available. New REST/SSE APIs must first be designed in OpenAPI, then implemented and tested in Backend. Generate TypeScript and Kotlin transport models from the contract where practical; keep domain and permission decisions in Backend rather than duplicating them in clients.

The present OpenAPI spec covers health, authentication, own-profile access, and non-streaming chat. The stream flag is not accepted. Existing `/api/v1/ai/chat` remains the compatibility route; any future versioned streaming contract must state framing, cancellation, error handling, and provider normalization separately.

### AI Gateway (planned expansion)

Keep provider adapters behind an internal capability contract. Each adapter owns its provider's authentication, request/response mapping, model identifiers, streaming semantics, timeout, and error mapping. Do not assume Anthropic, Gemini, OpenAI-compatible APIs, or media providers share a wire format. Provider keys stay server-side and should use an operator secret manager; stored integration credentials require encryption and redaction.

Routing, fallback, cost/latency policies, token accounting, and model comparison are **Planned**. They are not present in current `backend/src/server.ts`.

### Tools and Functions (planned)

Use a registry of versioned metadata: identifier, provider, input/output JSON Schema, permission class, configuration schema, availability state, and execution adapter. The registry describes capabilities; execution requires an independent authorization decision and an audited invocation record. Functions are server-owned pipeline stages (Filters, Pipes, Actions), not arbitrary scripts or client-provided code.

External code execution, browser scraping, database queries, mail, messaging, and media work must be explicitly scoped and isolated. No item in the Android static catalogue is a registered Backend tool today.

### Admin, audit, and integrations (planned)

Admin RBAC is enforced in Backend using deny-by-default permissions. Groups may constrain models and tools, but membership never bypasses resource ownership. Privileged mutations produce append-only audit events without secrets. Integrations use provider-specific adapters behind a common lifecycle contract (configure, test, enable/disable, revoke, audit); no connected integration is currently implemented.

### Android workspace and conversation experience (planned)

The current Composer only appends text locally. Future prompt controls (+ upload, `#` knowledge, `/` prompt, `@` model, web/tool selection, dictation and voice mode), model controls (temperature, top-p, system prompt and context), Workspace shortcuts, and multi-model comparison are **Planned**. A side panel for HTML/CSS/JavaScript/React/SVG/Mermaid Artifacts is also **Planned** and must render in a sandboxed origin/iframe with a restrictive CSP and no access to app tokens or parent storage.

There is no Temporary Chat mode today. If added, it must avoid durable conversation and long-term-memory writes by policy, and tell the user what operational/security logs and short-lived provider-side retention can still exist. It cannot claim “not stored anywhere” without verifying every service and retention path.

### Deployment shape (planned)

Initial Backend + PostgreSQL can remain a small deployable pair. Add Redis only when a shared rate-limit/queue use case is implemented and integration-tested. Add a Worker and isolated sandbox as distinct services only after trust boundaries, network policy, quotas, cleanup, and deployment support are validated. Admin is a separate web service. Railway is a possible target, not a current deployment; its documented GraphQL API and OAuth are detailed in `DEPLOYMENT_RAILWAY.md`.

## Delivery sequence

See [`PROJECT_ROADMAP.md`](PROJECT_ROADMAP.md). The immediate architecture/API-contract phase is documentation and contract validation only. Tool execution, Terminal, Admin, integrations, Android network wiring, and RAG remain outside this phase.
