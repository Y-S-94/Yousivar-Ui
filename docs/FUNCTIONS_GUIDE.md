# Functions guide

## Current status

There is no Functions registry, pipeline runtime, memory service, quota accounting, security filter, translation service, prompt optimizer, model router, research agent, or message action endpoint in this repository. Every function described below is **Planned**, not available in the app or API.

## Filters (planned)

| Filter | Intended behavior | Required controls and validation |
|---|---|---|
| Auto-Memory / Long-Term Memory | Propose user-approved durable facts and retrieve them for later turns | Explicit opt-in and per-item delete; user-scoped storage; exclude secrets/sensitive data by default; retention, access and deletion tests |
| Rate Limit / Token Quota | Enforce request/token budgets per user/group and time window | Atomic accounting, clear reset policy, abuse handling; Redis only when multi-process consistency is implemented and tested; never count estimated tokens as provider-reported usage without labelling |
| PII Redaction / Security Filter | Detect and redact likely secrets and personal data before external calls | No guarantee of perfect detection; configurable categories; never log raw values; adversarial false-negative tests and user-visible policy |
| Auto-Translation | Optionally translate to/from model language | Preserve original text and locale; opt-in/visible behavior; provider cost, failure and prompt-injection tests |
| Prompt Enhancer / Optimizer | Suggest a clarified prompt preserving user intent | Preview/accept control; never silently change the instruction or add permissions; before/after tests |

## Pipes (planned)

- **Multi-Model Router/Fallback:** provider capability registry, explicit routing policy and bounded retries. Avoid retrying non-idempotent tool actions automatically. Test unavailable providers, malformed output, cancellation, cost and fallback loops.
- **Deep Research/Agent Loop:** bounded step count, source provenance, per-source timeouts, prompt-injection defenses, user-approved tools, and a final evidence list. No autonomous loop is present now.
- **Custom Provider Wrappers:** keep OpenAI-compatible, Anthropic, Gemini and other adapters separate where request, response, safety and streaming formats differ. Validate each adapter against official provider schemas and real configured test accounts before marking it tested.

## Actions (planned)

Export PDF, Word and Markdown; send to Notion, Obsidian or Telegram; chart generation; and follow-up question generation are not implemented. Each should be a post-message action with an explicit permission, a preview where it writes externally, and server-side enable/disable policy. Export must scope source content to the current user and avoid silently uploading private conversation data.

## Proposed runtime contract

A function definition has a stable ID/version, stage (`filter`, `pipe`, `action`), strict input/output schema, configuration schema, permission requirements, ordering constraints, timeout/cancellation policy, and audit label. Pipeline execution is server-owned and bounded. The model may request a tool/function by identifier but cannot grant itself permission or supply credentials. Treat each function as **Planned** until it has an implementation, negative authorization tests, and real-service tests where an external service is involved.
