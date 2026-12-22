# AI engine

## Current status

The Backend implements an authenticated, non-streaming OpenAI-compatible chat-completions gateway at `POST /api/v1/ai/chat`. It requires `AI_BASE_URL` and `AI_API_KEY`; both are server process configuration. Integration tests verify request/response validation with an injected fetch implementation. No external provider account is configured or proven connected by this repository. See [`API_REFERENCE.md`](API_REFERENCE.md) and [`backend/openapi/openapi.yaml`](../backend/openapi/openapi.yaml).

Android has no provider interface, API client, model selector, real AI response path, streaming UI, cancellation, usage accounting or conversation persistence. Anthropic, Gemini, Perplexity, local models, provider discovery, routing, fallback, comparison and media models are **Planned**, not adapters available today.

## Planned adapter boundary

Each provider adapter must own its authentication method, request/response conversion, model identifiers, streaming protocol, limits, timeout, error mapping and usage semantics. OpenAI-compatible responses do not prove that another provider's API is wire-compatible. Keep provider secrets on the server and never compile them into the Android app.
