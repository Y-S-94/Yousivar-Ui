# Agent system

## Status: Not Implemented

There is no agent loop, planner, executor, memory service, tool call contract, or agent API in the current repository. The Android tool catalogue is static and cannot be invoked by a model. Do not interpret this design note as an available capability.

Any future agent must use a server-owned, allowlisted tool registry; strict structured inputs/outputs; bounded steps, wall time, retries and cost; cancellation; per-user authorization; and redacted audit events. A model cannot grant itself permissions or select credentials. Sensitive external writes require explicit user approval. Untrusted code must execute outside Fastify in a separately reviewed sandbox, never on the phone or host.

See [`TOOLS_GUIDE.md`](TOOLS_GUIDE.md), [`FUNCTIONS_GUIDE.md`](FUNCTIONS_GUIDE.md), and [`TERMINAL_SECURITY.md`](TERMINAL_SECURITY.md) for planned contracts and exit tests.
