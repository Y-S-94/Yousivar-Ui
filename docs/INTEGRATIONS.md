# Integrations framework

## Current status

No external connector registry, credential vault, connection-test API, webhook receiver, enable/disable API or integration audit trail exists. The Backend's configured OpenAI-compatible chat request is a server-side gateway slice; it is not a general integration framework. Entries below remain **Planned** until real adapters and provider tests exist.

## Connector contract (planned)

Each connector should expose a stable type/version, configuration schema, required OAuth scopes or credential fields, permission list, connect/test/revoke operations, health state, rate/timeout limits, and redacted audit events. Store tokens server-side, encrypt at rest with an operator-controlled key/managed KMS, rotate and revoke them, and never return full credential values after creation. User-owned connectors are isolated by `user_id`; workspace connectors require explicit admin grants.

Connection tests must make a real provider call when status is called **Tested**. A schema/unit test is not a successful external integration. Writes require an explicit user/admin grant and confirmation; webhook receivers verify signatures and reject replayed events.

## Candidate connectors and requirements

| Connector | Intended use | Credentials/dependencies | State and key risk |
|---|---|---|---|
| OpenAI-compatible AI | Existing non-streaming chat gateway | Backend `AI_BASE_URL` and `AI_API_KEY` | Implemented; tests exercise the adapter with injected fetch; no external provider account has been configured or verified |
| Anthropic, Gemini, Perplexity | Provider-specific model APIs | Per-provider server credentials and adapters | Planned; wire formats and OAuth/headers differ |
| GitHub | Repositories, issues, PRs, Actions and webhook events | OAuth or GitHub App installation credentials | Planned; default read-only and repository-limited; writes require approval; see `GITHUB_INTEGRATION.md` |
| Railway | Projects, environments, services, deployments and logs | Railway OAuth or appropriately scoped token | Planned; official GraphQL/OAuth entry points documented in `DEPLOYMENT_RAILWAY.md`; no project link exists |
| n8n, Zapier, Make | User-approved workflow triggers | Scoped webhook/API credentials | Planned; outbound SSRF, retries and duplicate action risks |
| Webhook Caller | Invoke a configured HTTPS endpoint with a scoped event payload | Per-destination signing secret or OAuth token | Planned; destination allowlist, signature verification, replay protection, timeout and idempotency |
| Telegram, Discord, Slack | Bot messaging and events | Bot token or OAuth grants | Planned; channel/workspace permission and outbound message confirmation |
| Google Drive, Calendar | Search documents and calendar actions | Google OAuth/API with minimum scopes | Planned; user consent, revocation and data retention |
| Notion, Obsidian | Export or sync notes | Notion OAuth/API; Obsidian local/plugin path needs separate design | Planned; external writes require preview/approval |
| PostgreSQL, MySQL, SQLite | Scoped read/query workflows | Separate per-connection credentials; SQLite file access via worker only | Planned; read-only by default, no app DB superuser, query/row/timeout limits |
| SearXNG | Search | Self-hosted endpoint and network policy | Planned; SSRF and instance privacy/rate policy |
| Tavily, Exa, Firecrawl | Search/crawl/extraction | Paid-service keys | Planned; cost caps, private-IP/redirect controls and source provenance |
| ComfyUI, Automatic1111, Flux | Image generation | Isolated/local service or paid API | Planned; endpoint trust, resource caps and unsafe output handling |
| ElevenLabs, Kokoro, EdgeTTS | Text-to-speech | Provider credential for hosted service; local runtime for self-hosted options | Planned; consent, voice data privacy, licensing and costs |
| Whisper | Speech-to-text | Isolated local model or configured hosted provider | Planned; uploaded file checks, retention and compute caps |
| SMTP/IMAP and Google mail | Email read/send | Verified mail provider or scoped OAuth | Planned; sender authorization, confirmation and anti-abuse rules |

## Transport and safety

Use HTTPS for external calls, fixed provider hosts where possible, bounded DNS/redirect handling, timeouts, response-size limits, redacted logs and per-connector quotas. Do not accept arbitrary user-supplied URLs as trusted connector endpoints without SSRF protections. Do not forward one provider's credentials or model-specific request fields to another provider.

## Verification matrix

Before marking any connector implemented/tested, add: configuration validation; credential redaction; real connection success and failure tests using an authorized account or service; timeout/network failure tests; permission and cross-user isolation tests; revoke/disable tests; webhook signature/replay tests where applicable; and operator setup/cost documentation. Do not put credential-bearing examples in Git.
