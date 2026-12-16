# Security notes

## Current protections

- No AI provider key is bundled in Android source or resources.
- Backend request body is validated with Zod and rate-limited.
- Authorization headers are configured for redaction in Fastify logs.
- Android requests only the Internet permission.
- Local chat state is volatile and is not represented as encrypted or backed up storage.

## Threat model and gaps

The gateway currently has no authentication or per-user authorization and must not be exposed as a production personal-data service. Add TLS at the ingress, authenticated sessions, authorization based on verified identity, persistent database access controls, abuse monitoring, and secret rotation before deployment. Never log provider credentials or message content by default. No arbitrary downloaded code is executed by the app.
