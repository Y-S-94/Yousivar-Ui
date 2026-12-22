# Tools guide

## Status and current behavior

The Android Tools screen is a local searchable catalogue. It is not connected to Backend and none of its cards executes a tool. Backend currently has no tools registry, tool routes, executor, sandbox, tool grants, or execution log. All tools below are **Planned** unless explicitly marked otherwise.

| Tool | Intended work | Dependencies/credentials | Permission and test boundary | Current status |
|---|---|---|---|---|
| Web search/scraper | Search and extract cited, bounded text | SearXNG self-hosted or Tavily/Exa/Firecrawl credentials; network allowlist | User-authorized search; SSRF, robots/access, content injection, output-size tests | Planned; no provider configured |
| ArXiv/Wikipedia/PubMed | Search and retrieve public research/reference records | Public APIs and their rate/user-agent rules | Read-only; source, attribution, timeout and malformed-data tests | Planned |
| YouTube transcript | Retrieve available captions and source metadata | Official permitted caption access or a compliant provider | User supplies URL; access/rights restrictions; no bypass of access controls | Planned |
| Python interpreter | Compute and process CSV/Excel/plots | Separate E2B or isolated local/Pyodide runtime; E2B needs account credentials | Explicit run consent, per-user file scope, CPU/RAM/time/disk quotas, escape and secret-exposure tests | Planned; no execution |
| GitHub | Read authorized repositories/issues/PRs and propose changes | OAuth or GitHub App credentials and repository grants | Read-only by default; branch/commit/PR require confirmation; scope/webhook/replay tests | Planned |
| Terminal/Shell | Run bounded development commands in an isolated workspace | Separate sandbox/worker service | Never Fastify or Android host; no root, host files, Docker socket, secrets or unbounded network; isolation tests required | Planned; not available |
| Workflow/webhook | Call user-configured workflow endpoints | n8n/Zapier/Make URLs and scoped tokens | Allowlisted HTTPS target, signed secret, timeout and replay protection | Planned |
| Messaging | Send/receive permitted Telegram, Discord or Slack operations | Bot/OAuth credentials | User/group scopes and explicit action grants; real provider integration tests | Planned |
| SQL | Query approved PostgreSQL/MySQL/SQLite data | Per-connection database credentials | Read-only default, tenant scoping, query/time/row limits; isolation and injection tests | Planned |
| Email/calendar | Search/send email or manage calendar events | IMAP/SMTP or Google OAuth/API credentials | Minimum scopes; sending/inviting requires confirmation; provider tests | Planned |
| Media | ComfyUI/A1111/Flux image, ElevenLabs/Kokoro/EdgeTTS speech, Whisper transcription | Local service or paid-provider credentials as applicable | File/content limits, consent, output scanning and provider failure tests | Planned |

## Registry contract (design only)

A future tool record should include stable ID and version, display metadata, provider, strict input/output JSON Schemas, configuration schema, permission class, required grants, health/configuration state, and audit policy. A listed or configured tool is not executable until a server-side adapter is enabled and tested.

Tool input comes from an untrusted model/user boundary. Validate it, resolve the acting user and grants in Backend, apply quotas, and produce an audit event with redacted arguments. Never allow a model to choose credentials, filesystem paths, executable names, arbitrary database connection strings, or unreviewed public URLs.

## Lifecycle (planned)

`discover → configure → test connection → grant/enable → execute → audit → revoke/disable`.

Connection tests must use a real configured service when one is claimed. Tests with generated local fixtures prove only schema/control behavior and must not be called provider integration tests. Credential test responses must redact secret values.

## Security and cost

- Scraping/search and URL inputs require SSRF controls, redirect revalidation, private/link-local IP blocking, size and timeout limits, and prompt-injection treatment.
- Code, Terminal and file processing require isolated execution, quotas, workspace separation, cleanup, and no host/Docker access.
- Database, email, chat and repository writes are denied by default; request the narrow grant for the specific action.
- E2B and hosted search/AI/media providers may charge by usage. Open-source/self-hosted options still incur compute, storage, maintenance and security work.

See [`TERMINAL_SECURITY.md`](TERMINAL_SECURITY.md), [`GITHUB_INTEGRATION.md`](GITHUB_INTEGRATION.md), and [`INTEGRATIONS.md`](INTEGRATIONS.md). No tool in this guide is currently implemented by the repository.
