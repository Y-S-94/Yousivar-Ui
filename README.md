<p align="center">
  <img
    src="https://i.postimg.cc/NfWYrZNn/YOUSIVAR-UIi.png"
    alt="YOUSIVAR–Ω Official Project Identity"
    width="100%"
  />
</p>

<h1 align="center">𝐘𝐎𝐔𝐒𝐈𝐕𝐀𝐑–Ω</h1>

<h3 align="center">THE INTELLIGENT AI ECOSYSTEM</h3>

<p align="center">
  An Android-first foundation for conversational AI and a curated, extensible tools ecosystem.
</p>

<p align="center">
  <a href="https://github.com/Y-S-94/Yousivar-Ui/actions/workflows/android-build.yml"><img src="https://img.shields.io/badge/CI-Android%20Build-2B3137?style=for-the-badge&logo=githubactions&logoColor=white" alt="Android build workflow" /></a>
  <a href="https://developer.android.com/"><img src="https://img.shields.io/badge/Platform-Android-0F7B3C?style=for-the-badge&logo=android&logoColor=white" alt="Android" /></a>
  <a href="https://kotlinlang.org/"><img src="https://img.shields.io/badge/Language-Kotlin-6B57E8?style=for-the-badge&logo=kotlin&logoColor=white" alt="Kotlin" /></a>
  <a href="https://developer.android.com/compose"><img src="https://img.shields.io/badge/UI-Jetpack%20Compose-4285F4?style=for-the-badge&logo=jetpackcompose&logoColor=white" alt="Jetpack Compose" /></a>
  <a href="https://gradle.org/"><img src="https://img.shields.io/badge/Build-Gradle-02303A?style=for-the-badge&logo=gradle&logoColor=white" alt="Gradle" /></a>
  <a href="https://github.com/Y-S-94/Yousivar-Ui"><img src="https://img.shields.io/badge/Repository-Yousivar--Ui-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub repository" /></a>
</p>

<p align="center">
  <a href="https://github.com/Y-S-94/Yousivar-Ui/commits/main"><img src="https://img.shields.io/github/last-commit/Y-S-94/Yousivar-Ui/main?style=flat-square&logo=github" alt="Last commit" /></a>
  <a href="https://github.com/Y-S-94/Yousivar-Ui/issues"><img src="https://img.shields.io/github/issues/Y-S-94/Yousivar-Ui?style=flat-square&logo=github" alt="Open issues" /></a>
  <a href="https://github.com/Y-S-94/Yousivar-Ui/pulls"><img src="https://img.shields.io/github/issues-pr/Y-S-94/Yousivar-Ui?style=flat-square&logo=github" alt="Pull requests" /></a>
  <a href="https://github.com/Y-S-94/Yousivar-Ui#readme"><img src="https://img.shields.io/badge/Docs-README-4B5563?style=flat-square&logo=readthedocs&logoColor=white" alt="Documentation" /></a>
  <img src="https://img.shields.io/badge/Status-Active%20Foundation-8A7DCC?style=flat-square" alt="Project status" />
  <img src="https://img.shields.io/badge/License-Unspecified-8A8A8A?style=flat-square" alt="License unspecified" />
</p>

---

## Table of Contents

1. [Introduction](#introduction)
2. [Project Vision](#project-vision)
3. [Mission](#mission)
4. [Key Features](#key-features)
5. [AI Ecosystem](#ai-ecosystem)
6. [AI Agent Architecture](#ai-agent-architecture)
7. [Tools Marketplace](#tools-marketplace)
8. [Supported AI Providers](#supported-ai-providers)
9. [Application Screens](#application-screens)
10. [Technology Stack](#technology-stack)
11. [Architecture](#architecture)
12. [Authentication](#authentication)
13. [Localization](#localization)
14. [Theme System](#theme-system)
15. [Database](#database)
16. [Backend](#backend)
17. [Installation](#installation)
18. [Configuration](#configuration)
19. [Building APK](#building-apk)
20. [Termux Build](#termux-build)
21. [GitHub Actions](#github-actions)
22. [Security](#security)
23. [Roadmap](#roadmap)
24. [Developer Profile](#developer-profile)
25. [Social Media](#social-media)
26. [Contact](#contact)
27. [Contributing](#contributing)
28. [License](#license)

---

## Introduction

**YOUSIVAR–Ω** is an Android-first project exploring a unified, extensible AI ecosystem for conversation, intelligent tools, and focused productivity. The repository combines a native Kotlin/Jetpack Compose client with an independent Fastify API gateway.

The current release is a foundation rather than a complete AI platform. It includes a branded dashboard, chat interface, searchable catalog, bilingual layout controls, theme controls, and a backend with account authentication and an OpenAI-compatible gateway. Android AI responses, streaming, agents, memory, tool execution, Android login UI, and persistent chat remain subject to the implementation status documented below.

## Project Vision

Build one considered interface for ideas and intelligent action: a system where conversations, tools, documents, models, and integrations can grow into a coherent user experience without compromising clarity or user control.

The long-term vision is modular and provider-agnostic:

- Practical intelligent conversations.
- Permission-aware autonomous assistance.
- Multiple model providers.
- Discoverable, purpose-built tools.
- Document and knowledge workflows.
- Automations that remain bounded and understandable.
- Extensible integrations designed around clear contracts.
- A calm, accessible, Android-first experience.

## Mission

- Make useful AI interaction accessible on Android.
- Separate presentation, domain, and data concerns as the project grows.
- Prefer modular, open technologies and verifiable integrations.
- Keep provider credentials on the backend.
- Present incomplete capabilities honestly.
- Give users control over language, theme, and sensitive actions.
- Design agents and tools around explicit permission, bounded execution, and auditability.

## Key Features

### Status legend

| Status | Meaning |
|---|---|
| Android authenticated API client | **Foundation** | Typed Retrofit/Moshi client and encrypted bearer-session storage; APK build still needs network-capable verification. |
| Persistent conversations | **Implemented** | PostgreSQL owner-scoped CRUD/search and provider-backed message persistence are integration tested. |
| Streaming chat | **Foundation** | Backend SSE route exists; Android SSE consumption is pending. |
| Real bounded tools | **Foundation** | Calculator, JSON processing and date/time execute through PostgreSQL-backed tool handlers; broader catalogue remains planned. |
| **Implemented** | Present and verifiable in the current repository. |
| **Foundation** | A starter or interface exists, but end-to-end behavior is incomplete. |
| **Planned** | Documented direction, not yet shipped. |

| Area | Status | Verified behavior |
|---|---|---|
| Android dashboard | **Implemented** | Compose screen with YOUSIVAR branding and bottom navigation. |
| Conversation interface | **Foundation** | Composer and disconnected-provider state are present; no AI client response is wired. |
| Conversation history | **Planned** | No Room models or persistence are implemented. |
| Streaming chat | **Planned** | Backend currently uses `stream: false` and Android has no streaming UI. |
| Temporary chat | **Not Implemented** | No temporary mode or saved conversation system exists. |
| Compare models | **Planned** | No model selector, side-by-side run, or provider routing exists. |
| Prompt controls and Artifacts | **Planned** | No upload/knowledge/prompt/model command bar or isolated preview panel exists. |
| Markdown and code rendering | **Planned** | No dedicated rich rendering implementation is present. |
| AI agents | **Planned** | Agent architecture is documented but no orchestration or executor is shipped. |
| Tools catalog | **Implemented** | Searchable catalog with writing, programming, documents, research, and productivity entries. |
| Tool execution | **Not Implemented** | The Android catalog is static UI; Backend has no registry or execution adapter. |
| Favorites and usage history | **Planned** | No persistence or history UI is implemented. |
| Authentication | **Foundation** | Backend registration, login, logout, PostgreSQL sessions, and user-owned profile access are implemented; registration is off by default in production. Android login UI and account recovery remain future work. |
| English and Arabic | **Foundation** | RTL/LTR direction switching and resource strings are present; translations remain incomplete. |
| Dark and light themes | **Foundation** | The app currently renders a dark palette; the settings switch does not change the palette, and light/system themes are not implemented. |
| Document intelligence | **Planned** | No PDF, extraction, summarization, or document Q&A implementation exists. |

### AI chat

- **Foundation:** a chat composer and disconnected-provider state.
- **Implemented, requires configuration:** a non-streaming OpenAI-compatible Backend gateway. Provider output validation is tested with an injected fetch response; no real provider account is configured or verified here.
- **Planned:** multiple sessions and persistent history.
- **Planned:** streaming responses and cancellation.
- **Planned:** Markdown, rich code blocks, message editing, retry, and deletion.

### AI agents

- **Planned:** agent orchestration and context assembly.
- **Planned:** bounded planning and allowlisted tool execution.
- **Planned:** memory and execution history.
- **Planned:** explicit permission for sensitive operations.
- **Required:** confirmation and audit trails before destructive or external actions.

### Personalization

- **Implemented:** English and Arabic resources and runtime RTL direction switching.
- **Implemented:** dark interface palette and an appearance control.
- **Planned:** persisted language and theme preferences.
- **Planned:** complete Arabic translation coverage and system-theme support.

## AI Ecosystem

The repository currently contains two executable surfaces:

1. A native Android application under `app/`.
2. A provider-facing Fastify gateway under `backend/`.

The intended ecosystem is larger than the current implementation:

- Android interface and user experience.
- Provider gateway and credential isolation.
- AI chat and model routing.
- Agent orchestrator and context management.
- Allowlisted tool registry.
- Document intelligence.
- Marketplace metadata and execution adapters.
- Authentication and account data.
- Persistent chat, memory, and usage history.

These components should remain separated. The Android client should not receive provider secrets, and the gateway should authenticate and authorize callers before exposing production operations.

## AI Agent Architecture

No autonomous agent is shipped yet. The following describes the planned design and the boundary required before agent execution is introduced.

```mermaid
flowchart LR
    U[User]
    UI[Android Interface]
    AO[AgentOrchestrator]
    C[AgentContext]
    M[AgentMemory]
    P[AgentPlanner]
    TR[ToolRegistry]
    PM[ToolPermissionManager]
    AI[AI Provider]
    EX[AgentExecutor]
    R[Execution Result]
    RESP[User Response]

    U --> UI
    UI --> AO
    AO --> C
    AO --> M
    AO --> P
    P --> TR
    TR --> PM
    PM --> AI
    AI --> EX
    EX --> R
    R --> AO
    AO --> RESP
    RESP --> U
```

| Planned component | Responsibility |
|---|---|
| `AgentOrchestrator` | Coordinates a bounded run between the interface, context, planner, tools, provider, and result handling. |
| `AgentMemory` | Stores approved memory or conversation state; synchronization and storage are not implemented. |
| `AgentContext` | Assembles relevant user, conversation, system, and tool context with explicit limits. |
| `AgentPlanner` | Produces an understandable plan and step budget before execution. |
| `AgentExecutor` | Executes approved steps, handles cancellation, and records structured outcomes. |
| `ToolRegistry` | Registers allowlisted tools and separates metadata from executable implementations. |
| `ToolPermissionManager` | Enforces consent and permission checks for sensitive or external operations. |

The agent model must use allowlisted tools, bounded step counts and timeouts, cancellation, structured audit records, and explicit confirmation for sensitive actions. It must not execute downloaded code or destructive operations without confirmation.

## Tools Marketplace

The Android app currently includes a discoverable tools catalog. Catalog entries are metadata or UI previews, not guaranteed executable services.

| Catalog category | Current entries |
|---|---|
| Writing | AI Writer, Text Summarizer, Translator |
| Programming | Code Generator, Code Explainer |
| Productivity | Email Writer |
| Research | Research Assistant |
| Documents | Document Analyzer |
| Creative Tools | Planned future categories |
| Media | Planned future categories |

### Marketplace behavior

| Capability | Status |
|---|---|
| Tool discovery | **Implemented** |
| Tool search | **Implemented** |
| Category display | **Implemented** |
| Tool details | **Foundation** |
| Favorites | **Planned** |
| Tool execution | **Planned** |
| Tool permissions | **Planned** |
| Usage history | **Planned** |
| Extensible adapters | **Planned** |

Tool execution must remain separate from catalog metadata. Future implementations should validate inputs, request user permission where appropriate, enforce timeouts, and return structured results.

## Supported AI Providers

The backend is currently an OpenAI-compatible proxy starter. It is not an Android-connected multi-provider engine.

| Provider or endpoint | Integration status | Configuration | Streaming | Model selection |
|---|---|---|---|---|
| OpenAI-compatible API | **Foundation** | `AI_BASE_URL`, `AI_API_KEY` | Not implemented; gateway forces `stream: false` | Request body accepts a model identifier |
| Google Gemini | **Planned** | Provider adapter and credentials policy required | Not implemented | Planned |
| Anthropic | **Planned** | Provider adapter and credentials policy required | Not implemented | Planned |
| Custom endpoint | **Planned** | Additional URL, authentication, and schema contracts required | Planned | Planned |
| Local AI provider | **Planned** | Secure local-network or on-device integration required | Planned | Planned |

Do not publish API keys or credentials in source, resources, logs, issues, or this README.

## Application Screens

The repository does not contain verified application screenshots. Screenshots must be added only after a successful build and actual device or emulator capture.

### Screenshot placeholder

<p align="center">
  <img
    src="brand-reference.png"
    alt="YOUSIVAR–Ω brand reference placeholder"
    width="280"
  />
</p>

`brand-reference.png` is a supplied identity reference, not an application screenshot. No product screen should be represented as a screenshot until it has been captured from the app.

## Technology Stack

### Android client

| Technology | Repository evidence |
|---|---|
| Kotlin | Native Kotlin application sources |
| Android SDK | Minimum SDK 26, target SDK 35 |
| Jetpack Compose | Compose Material 3 UI |
| Material 3 | Material 3 theme and components |
| Coroutines | Declared in app dependencies |
| Navigation Compose | Declared in app dependencies |
| Room | Declared runtime dependencies; no models or migrations are implemented |
| Android Gradle Plugin | 9.3.1 |
| Gradle | 9.5.0 |
| JDK | 17 |

The repository also declares lifecycle, Core KTX, Activity Compose, Compose UI, and Compose tooling dependencies. Hilt, Retrofit, OkHttp, DataStore, and other libraries should not be listed as implemented until they are present in the build and source.

### Backend

| Technology | Repository evidence |
|---|---|
| Node.js | 24 or newer for the Fastify gateway |
| TypeScript | `backend/tsconfig.json` and ESM TypeScript source |
| Fastify | 5.x (locked in `backend/package-lock.json`) |
| Zod | 4.6.7 request and response validation |
| `@fastify/rate-limit` | 30 requests per minute; stricter auth-route limits |
| PostgreSQL (`pg`) | Account and session storage |
| `@fastify/cors` | Exact configured browser origins |
| OpenAI-compatible HTTP API | First chat-completions gateway slice |

PostgreSQL persistence is implemented for accounts and sessions. Chat history, Android Room data, Redis-backed multi-instance rate limiting, and account recovery are not implemented.

## Architecture

```text
Yousivar-Ui/
├── app/
│   ├── build.gradle.kts
│   └── src/main/
│       ├── AndroidManifest.xml
│       ├── java/com/yousivar/omega/
│       │   └── MainActivity.kt
│       └── res/
│           ├── drawable/
│           ├── drawable-nodpi/
│           ├── values/
│           └── values-ar/
├── backend/
│   ├── openapi/openapi.yaml
│   ├── migrations/
│   ├── package.json
│   └── src/
├── docs/
│   ├── AGENT_SYSTEM.md
│   ├── AI_ENGINE.md
│   ├── API_REFERENCE.md
│   ├── ARCHITECTURE.md
│   ├── ADMIN_GUIDE.md
│   ├── DEPLOYMENT_RAILWAY.md
│   ├── FUNCTIONS_GUIDE.md
│   ├── GITHUB_INTEGRATION.md
│   ├── INTEGRATIONS.md
│   ├── PROJECT_ROADMAP.md
│   ├── SECURITY.md
│   ├── TERMINAL_SECURITY.md
│   └── TOOLS_GUIDE.md
├── .github/workflows/android-build.yml
├── brand-reference.png
├── build.gradle.kts
├── gradle/libs.versions.toml
├── settings.gradle.kts
├── BUILD.md
├── TERMUX_BUILD.md
├── PROJECT_STATUS.md
└── README.md
```

### Layer boundaries

| Layer | Current state |
|---|---|
| Presentation | Compose screens and state in `MainActivity.kt` |
| Domain | Provider, chat, tool, and memory contracts remain planned |
| Data | Android gateway client, Room data, and repositories are not implemented |
| AI gateway | Fastify proxy starter validates requests and returns provider JSON |
| Agent system | Documentation exists; executable orchestration does not |
| Marketplace | Searchable in-app catalog; execution does not exist |
| Authentication | Backend registration, login/logout, hashed bearer sessions, and profile ownership checks are implemented; Android integration is planned |
| Database | Backend account/session tables are implemented; Android Room and chat persistence are not |
| Security | Server-side credential boundary and threat model documented |

## Authentication

Backend authentication is implemented as a foundation. Accounts use salted scrypt password hashes, and PostgreSQL stores only digests of opaque 32-byte bearer sessions. Sessions expire after 30 days and logout revokes the current session. The existing chat route requires an authenticated session.

The backend exposes registration, login, logout, session verification, and owner-checked profile access. The Android app does not yet include login UI or a token-storage client. Email verification, account recovery, multi-factor authentication, and abuse monitoring remain deployment/product work.

Planned requirements include:

- Secure registration and login.
- Expiring, rotated sessions.
- Server-side authorization.
- Role or scope enforcement.
- Account deletion and data export.
- Protected message, memory, tool, and usage data.

## Localization

The app contains English and Arabic resources and runtime layout-direction switching.

| Capability | Status |
|---|---|
| English resources | **Foundation** |
| Arabic resources | **Foundation** |
| RTL/LTR switching | **Implemented** |
| Complete Arabic translation | **Planned** |
| Externalized hardcoded strings | **Planned** |
| Language preference persistence | **Planned** |

## Theme System

The current app uses a dark Material 3-compatible palette and a theme toggle state.

| Capability | Status |
|---|---|
| Dark appearance | **Foundation** |
| Theme toggle control | **Implemented** |
| Theme preference persistence | **Planned** |
| Light theme | **Planned** |
| System theme following | **Planned** |

## Database

Backend PostgreSQL storage is implemented for accounts and sessions. Android Room chat persistence, message repositories, and migrations are not implemented.

Room runtime dependencies are declared, but no entities, DAOs, repositories, migrations, or Android database wiring are present. Backend account/session persistence exists; Redis-backed rate limiting is not configured.

Planned data includes encrypted or scoped chat records, tool execution history, memory records, user sessions, and provider configuration metadata. Secrets must not be stored in a database exposed to the Android client.

## Backend

The Fastify gateway is independently deployable and requires PostgreSQL for registration and session management.

```text
GET  /health
GET  /ready
POST /api/v1/auth/register
POST /api/v1/auth/login
POST /api/v1/auth/logout
GET  /api/v1/auth/me
GET  /api/v1/users/:userId
POST /api/v1/ai/chat
```

The authenticated chat endpoint:

- Validates roles, message count, content length, request size, and provider response shape with Zod.
- Requires a valid bearer session; profile reads are scoped to the authenticated owner.
- Requires `AI_BASE_URL` and `AI_API_KEY`.
- Sends a non-streaming chat-completions request.
- Uses a 60-second provider timeout.
- Returns structured configuration or provider errors.
- Redacts authorization headers and logs security events without passwords or session tokens.
- Applies a 30-request-per-minute rate limit.

Provider response validation accepts documented optional fields such as `system_fingerprint`, `service_tier`, and token detail objects while retaining strict checks for required fields and known optional value types. Session cleanup is available as a periodic one-shot command: `npm run sessions:cleanup` from `backend/`. Rate limits currently live in process memory; the optional Redis integration offered by the Fastify plugin is not configured or tested here, so multi-replica shared limiting is not supported by this repository yet. Public registration should remain closed until email verification, account recovery, real mail delivery, and abuse operations are in place.

Android authentication UI and client integration, streaming, provider discovery, chat history, and persistent state are not implemented. The backend persists accounts and sessions.

See [API_REFERENCE.md](docs/API_REFERENCE.md) for the starter contract.

## Installation

### Requirements

- JDK 17
- Android SDK 37.1 platform package
- Android SDK Build Tools 36.0.0
- Gradle 9.5.0
- Android Gradle Plugin 9.3.1
- Android Studio or an equivalent compatible build environment
- Git

### Clone

```sh
git clone https://github.com/Y-S-94/Yousivar-Ui.git
cd Yousivar-Ui
```

### Android Studio

1. Open the cloned repository directory in Android Studio.
2. Allow Gradle synchronization.
3. Set a JDK 17 Gradle JDK.
4. Install Android SDK Platform 37.1 and Build Tools 36.0.0.
5. Create `local.properties` if needed:

```properties
sdk.dir=/absolute/path/to/Android/Sdk
```

6. Open `app/src/main/java/com/yousivar/omega/MainActivity.kt` and run the `app` configuration.

`local.properties` is ignored by Git and must not contain private credentials.

## Configuration

Backend environment variables are documented in [.env.example](.env.example):

```dotenv
PORT=8080
HOST=127.0.0.1
AI_BASE_URL=
AI_API_KEY=
```

Start the gateway from the repository root:

```sh
cd backend
npm install
cp ../.env.example ../.env
npm run dev
```

Configure `AI_BASE_URL` as the base URL of an OpenAI-compatible chat-completions provider and set `AI_API_KEY` in the backend process environment. Do not place the key in Android resources or source.

Example model request:

```json
{
  "model": "model-id",
  "messages": [
    {
      "role": "user",
      "content": "Explain this architecture."
    }
  ]
}
```

The Android app is not yet connected to this endpoint. Provider adapters, model discovery, streaming, cancellation, and usage accounting remain future work.

## Building APK

Run tests:

```sh
./gradlew --no-daemon test
```

Build a debug APK:

```sh
./gradlew --no-daemon assembleDebug
```

Clean build:

```sh
./gradlew --no-daemon clean
./gradlew --no-daemon assembleDebug
```

Expected APK location:

```text
app/build/outputs/apk/debug/app-debug.apk
```

Before installing, verify the file exists and is non-empty:

```sh
test -s app/build/outputs/apk/debug/app-debug.apk
ls -lh app/build/outputs/apk/debug/app-debug.apk
```

Install through Android Studio or an authorized package installer. ADB installation requires a device or emulator and an authorized host:

```sh
adb install app/build/outputs/apk/debug/app-debug.apk
```

The debug APK was built and verified locally on Termux on 2026-12-22 using the Termux-native AAPT2 override. See [TERMUX_BUILD.md](TERMUX_BUILD.md) for the exact command and platform notes.

## Termux Build

Android Gradle Plugin host tools include Linux x86_64 binaries that do not run directly on ARM64 Termux. The native AAPT2 override was used successfully for a local APK build; Ubuntu GitHub Actions remains the reproducible build route.

### Local Termux route

Only use this route if a verified JDK 17 and Android SDK installation are available:

```sh
export JAVA_HOME=/verified/path/to/jdk17
export ANDROID_HOME=/verified/path/to/android-sdk
export ANDROID_SDK_ROOT="$ANDROID_HOME"
```

Create `local.properties`:

```properties
sdk.dir=/verified/path/to/android-sdk
```

Build:

```sh
sh gradlew --no-daemon -Pandroid.aapt2FromMavenOverride="$(command -v aapt2)" test
sh gradlew --no-daemon -Pandroid.aapt2FromMavenOverride="$(command -v aapt2)" assembleDebug
test -s app/build/outputs/apk/debug/app-debug.apk
```

### GitHub Actions route

1. Push to `main`, open a pull request, or dispatch the workflow manually.
2. Open **Actions → Android build**.
3. Download the `yousivar-omega-debug` artifact after a successful run.

See [TERMUX_BUILD.md](TERMUX_BUILD.md) for the repository-specific notes.

## GitHub Actions

The workflow [android-build.yml](.github/workflows/android-build.yml) is present and runs on:

- Pushes to `main`
- Tag pushes
- Pull requests
- Manual dispatch

The workflow has separate Android and Backend security jobs. The Backend job:

- Uses Node.js 24 and a temporary PostgreSQL 16 service.
- Installs from `backend/package-lock.json` with `npm ci`.
- Runs `npm audit --audit-level=high`, applies the schema migration, and builds/tests the backend.

The Android job:

- Checks out the repository.
- Installs Temurin JDK 17.
- Sets up Gradle 9.5.0.
- Installs Android SDK platform 37.1 and Build Tools 36.0.0.
- Accepts SDK licenses.
- Runs Gradle unit tests.
- Builds the debug APK.
- Verifies the output file is non-empty.
- Uploads `app-debug.apk` as `yousivar-omega-debug`.
- Creates a GitHub release for non-pull-request events.

Release signing is not configured. Publishing a release with signing material requires protected secrets and a dedicated signing step.

## Security

Security and privacy requirements:

- Keep AI provider API keys server-side.
- Never commit credentials, signing keys, or private tokens.
- Use HTTPS at every production gateway ingress.
- Add authenticated sessions and authorization before deployment.
- Redact credentials and sensitive message content from logs.
- Validate every network and file input.
- Apply provider timeouts, bounded responses, and rate limits.
- Confirm sensitive or destructive agent actions.
- Restrict tools through an allowlisted registry.
- Encrypt or protect persistent personal data.
- Add abuse monitoring and secret rotation.

The Android app currently requests Internet access only. The Fastify gateway validates request bodies, redacts authorization and cookie headers, and persists account/session records in PostgreSQL. It does not persist chat messages.

See [SECURITY.md](docs/SECURITY.md) for the repository threat model and known gaps.

## Roadmap

| Status | Milestone |
|---|---|
| [x] Core Android foundation | Kotlin, Compose, branded dashboard |
| [x] Arabic and English foundation | Resource sets and runtime RTL/LTR switching |
| [x] Dark appearance foundation | Black and silver interface |
| [x] Tools catalog foundation | Searchable discoverable entries |
| [x] Fastify API gateway | PostgreSQL auth/session storage, validation, rate limiting, OpenAI-compatible proxy |
| [x] CI build workflow | Ubuntu build, test, APK verification, artifact upload |
| [ ] AI provider engine | Android network client and provider contracts |
| [ ] Streaming chat | Gateway streaming and Android rendering |
| [ ] Persistent conversations | Room or backend storage |
| [ ] Agent orchestration | Planner, executor, memory, and audit records |
| [ ] Tool execution | Implementation registry and permission manager |
| [x] Backend authentication foundation | Registration, login/logout, bearer sessions, and owner-checked profile access |
| [ ] Complete localization | Full strings and persisted language choice |
| [ ] Light and system themes | Persisted theme policy |
| [ ] Document processing | PDF, extraction, summarization, and Q&A |
| [ ] Memory system | Scoped persistence and synchronization |
| [ ] Automated tests | Unit, integration, and UI coverage |
| [ ] Voice integration | Capture and playback |
| [ ] Production release | Verified APK, signing, deployment, and monitoring |

Detailed remaining work is recorded in [PROJECT_STATUS.md](PROJECT_STATUS.md).

### Architecture, API, and planned platform guides

- [Implementation audit](docs/IMPLEMENTATION_AUDIT.md) and [latest implementation report](docs/FINAL_IMPLEMENTATION_REPORT.md)
- [Architecture and implementation status](docs/ARCHITECTURE.md)
- [OpenAPI contract for implemented routes only](backend/openapi/openapi.yaml) and [API reference](docs/API_REFERENCE.md)
- [Project roadmap](docs/PROJECT_ROADMAP.md)
- [Tools](docs/TOOLS_GUIDE.md) and [Functions](docs/FUNCTIONS_GUIDE.md)
- [Admin](docs/ADMIN_GUIDE.md), [integrations](docs/INTEGRATIONS.md), and [GitHub integration](docs/GITHUB_INTEGRATION.md)
- [Terminal security](docs/TERMINAL_SECURITY.md) and [Railway deployment/integration](docs/DEPLOYMENT_RAILWAY.md)
- [Security notes](docs/SECURITY.md)

These guides distinguish implemented and tested behavior from planned work. In particular, the OpenAPI file contains only live Backend endpoints; it does not advertise planned tools, Admin, streaming, or external connector routes.

## Developer Profile

<div align="center">

Repository maintainer: [Y-S-94](https://github.com/Y-S-94)

`Android-first` · `Kotlin` · `Jetpack Compose` · `AI systems`

</div>

The supplied biography only identifies the repository owner and public profile links. No additional professional, employment, or personal claims are inferred here.

## Social Media

<div align="center">

| Platform | Profile |
|---|---|
| <a href="https://www.tiktok.com/@zix8ii?_r=1&_d=f3c01a6371bii9&sec_uid=" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/TikTok-000000?style=for-the-badge&logo=tiktok&logoColor=white" alt="TikTok" /></a> | <a href="https://www.tiktok.com/@zix8ii?_r=1&_d=f3c01a6371bii9&sec_uid=" target="_blank" rel="noopener noreferrer">@zix8ii</a> |
| <a href="https://www.facebook.com/share/19u4QUKFTL/" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/Facebook-1877F2?style=for-the-badge&logo=facebook&logoColor=white" alt="Facebook" /></a> | <a href="https://www.facebook.com/share/19u4QUKFTL/" target="_blank" rel="noopener noreferrer">Facebook Profile</a> |
| <a href="https://www.snapchat.com/add/fi1_oo?share_id=ez2rePla17Q&locale=ar-JO" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/Snapchat-FFFC00?style=for-the-badge&logo=snapchat&logoColor=000000" alt="Snapchat" /></a> | <a href="https://www.snapchat.com/add/fi1_oo?share_id=ez2rePla17Q&locale=ar-JO" target="_blank" rel="noopener noreferrer">@fi1_oo</a> |
| <a href="https://t.me/B0SS_S1" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/Telegram-26A5E4?style=for-the-badge&logo=telegram&logoColor=white" alt="Telegram" /></a> | <a href="https://t.me/B0SS_S1" target="_blank" rel="noopener noreferrer">@B0SS_S1</a> |
| <a href="https://www.instagram.com/55.0?cplk=cGNucHY5bzlxYzl0" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/Instagram-E4405F?style=for-the-badge&logo=instagram&logoColor=white" alt="Instagram" /></a> | <a href="https://www.instagram.com/55.0?cplk=cGNucHY5bzlxYzl0" target="_blank" rel="noopener noreferrer">@55.0</a> |
| <a href="https://wa.link/lc6f5w" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/WhatsApp-25D366?style=for-the-badge&logo=whatsapp&logoColor=white" alt="WhatsApp" /></a> | <a href="https://wa.link/lc6f5w" target="_blank" rel="noopener noreferrer">WhatsApp</a> |
| <a href="https://x.com/You_sh94" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/X-000000?style=for-the-badge&logo=x&logoColor=white" alt="X" /></a> | <a href="https://x.com/You_sh94" target="_blank" rel="noopener noreferrer">@You_sh94</a> |
| <a href="https://www.threads.com/@1.0_v_" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/Threads-000000?style=for-the-badge&logo=threads&logoColor=white" alt="Threads" /></a> | <a href="https://www.threads.com/@1.0_v_" target="_blank" rel="noopener noreferrer">@1.0_v_</a> |
| <a href="https://www.linkedin.com/in/yousef-z-445aba414?utm_source=share_via&utm_content=profile&utm_medium=member_android" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/LinkedIn-0A66C2?style=for-the-badge&logo=linkedin&logoColor=white" alt="LinkedIn" /></a> | <a href="https://www.linkedin.com/in/yousef-z-445aba414?utm_source=share_via&utm_content=profile&utm_medium=member_android" target="_blank" rel="noopener noreferrer">LinkedIn Profile</a> |
| <a href="https://discord.gg/kgwKFPTmZE" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white" alt="Discord" /></a> | <a href="https://discord.gg/kgwKFPTmZE" target="_blank" rel="noopener noreferrer">Discord Server</a> |
| <a href="https://youtube.com/@shaheenos?si=zhAQOa0MO2K6jKiS" target="_blank" rel="noopener noreferrer"><img src="https://img.shields.io/badge/YouTube-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="YouTube" /></a> | <a href="https://youtube.com/@shaheenos?si=zhAQOa0MO2K6jKiS" target="_blank" rel="noopener noreferrer">@shaheenos</a> |

</div>

## Contact

| Channel | Address |
|---|---|
| Gmail | [shaheen.group000@gmail.com](mailto:shaheen.group000@gmail.com) |
| Yahoo Mail | [shaheen.group000@yahoo.com](mailto:shaheen.group000@yahoo.com) |

For project-specific issues or technical requests, use:

- [GitHub Issues](https://github.com/Y-S-94/Yousivar-Ui/issues)
- [Pull Requests](https://github.com/Y-S-94/Yousivar-Ui/pulls)
- [GitHub Profile](https://github.com/Y-S-94)

## Contributing

Contributions should preserve the distinction between implemented behavior and planned functionality.

1. Fork the repository.
2. Create a focused branch:

```sh
git switch -c feature/your-change
```

3. Follow the existing Kotlin, Compose, and TypeScript patterns.
4. Keep provider secrets out of Android source and Git history.
5. Add or update relevant tests.
6. Run:

```sh
./gradlew --no-daemon test
./gradlew --no-daemon assembleDebug
```

7. Verify any backend changes with the backend build:

```sh
cd backend
npm install
npm run build
```

8. Open a pull request with:
   - A concise summary.
   - Verified implementation details.
   - Test commands and results.
   - Screenshots or recordings only for real UI changes.
   - Explicit notes for privacy or security impact.

Do not add fake feature completion, fabricate provider support, or weaken security boundaries.

## License

No `LICENSE` or `COPYING` file was found in this repository. The project license has **not yet been specified**, and this README does not grant or infer a license.
