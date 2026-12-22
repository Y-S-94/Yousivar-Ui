# Architecture

The Android client uses Kotlin, Jetpack Compose, Material 3, and a single-activity entry point. UI is currently organized into composable screen functions in `MainActivity.kt`; this is intentionally an initial vertical slice and should be split into feature, domain, and data modules before adding persistence or complex flows.

The `backend/` service is an independent Fastify process. The Android app currently has no network client wired to it. The gateway stores accounts and opaque sessions in PostgreSQL, authenticates chat requests, validates request and provider response shapes, rate-limits requests, and proxies an OpenAI-compatible chat completion using credentials held by the backend process.

## Planned boundaries

- Presentation: Compose screens and state holders.
- Domain: provider, chat, tool, and memory contracts.
- Data: Room and remote implementations.
- AI gateway: provider adapters and secure server credentials.
- Agent execution: bounded plans, allowlisted tools, explicit permission checks.
- Marketplace: metadata catalog separate from execution implementations.

Android-side authentication integration, memory synchronization, streaming, and plugin execution are not implemented in this foundation. Backend registration, login, logout, bearer sessions, and profile ownership checks are implemented.
