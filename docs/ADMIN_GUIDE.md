# Admin guide

## Status

There is no web Admin Dashboard, admin identity, RBAC/group model, management API, admin audit table, or user/model/tool/integration administration today. The existing Backend user profile is not an admin API. All dashboard functions in this guide are **Planned**.

## Proposed sections

| Section | Planned responsibilities | Server-side enforcement |
|---|---|---|
| Dashboard | Service health, deployment and usage summaries | Read-only aggregate permissions; health signals must not expose secrets |
| Users and Groups | Invite/manage accounts, assign roles/groups, sessions and registration settings | Admin policy; user ownership; step-up confirmation for destructive actions; audit all mutations |
| Models | Provider/model availability, limits, routing policy | Secret references are redacted; role/group grants checked on every request |
| Tools | Registry, schema, enablement and connection test | Per-tool permission and secret scope; execution remains in isolated adapters |
| Functions | Filter/Pipe/Action enablement and order | Versioned policy, bounded pipeline; write audit record |
| Integrations | Configure/test/disable connectors and scopes | Encrypt credentials at rest; show one-time secret once; revoke and redact |
| Knowledge | User/group document collections, file ingestion, embeddings, hybrid search and reranking | Every document/chunk inherits an owner or explicit group ACL; deny-by-default retrieval |
| Monitoring | Redacted operation, provider and worker telemetry, health, errors, latency and usage | No conversation bodies or credential values by default; audit access to sensitive logs |
| Settings | Registration, quotas, retention and policy | Validation, safe defaults, change history and rollback plan |

## Identity, roles, and groups (planned)

Use named roles backed by explicit permission identifiers, not UI-only role checks. Proposed baseline: `user` (own resources), `operator` (service operations), `admin` (user and policy management), and a tightly scoped `owner` for installation-level settings. This is a proposal, not an existing grant. Membership and role changes must be authorized and audited in Backend. Group constraints may reduce model/tool/knowledge access; they must not expand an individual user's resource ownership.

No user is an administrator by default. Define bootstrap/admin recovery before deployment. Add tests for unauthenticated access, user-to-admin escalation, cross-group reads, revoked admin sessions, and auditing of allow/deny and mutation outcomes.

## SSO and account lifecycle (planned)

Google, GitHub, Microsoft, Keycloak, Authentik and LDAP are not configured. Design OIDC/OAuth flows around server-side state/nonce/PKCE and provider-specific scopes. LDAP, if ever needed, belongs behind a separately reviewed connector. Registration toggle, invitations, email verification, recovery, device/session management, and session-wide revocation are not current features.

Document processing candidates include Apache Tika, Docling and Unstructured, plus an embedding model, vector/hybrid index and reranker. No parser, embedding model, knowledge database or RAG permission model is selected or implemented. Each ingestion path needs file-type/size limits, malware/content handling, user/group ACL propagation and delete/reindex tests.

## Admin interface boundary

The planned `admin/` web application is a presentation client. It does not connect to PostgreSQL, hold provider credentials, decide authorization, or call Railway/GitHub with broad credentials directly. Every API endpoint checks permission and resource scope. Destructive and external write operations use a confirmation record bound to the displayed action and target.

Model Arena and side-by-side answer evaluation, token/cost summaries, provider availability and deployment metrics are all **Planned**. Token usage/cost must be labelled with its source (provider-reported, estimated, or unavailable); do not imply cost accuracy when provider pricing or usage data is missing.

## Operations and cost

Monitoring can expose request counts, durations, error classes and provider health without raw prompt content. Retention, export and access controls must be specified before collecting user telemetry. OAuth, email, hosted monitoring, model providers and managed databases may incur costs; no service or account is connected by this repository.
