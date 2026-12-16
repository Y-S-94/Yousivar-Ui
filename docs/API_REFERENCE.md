# API reference (starter)

## `GET /health`

Returns service status and product name. Use for process health only, not as a provider readiness check.

## `POST /api/v1/ai/chat`

Body: `{ "model": "model-id", "messages": [{ "role": "user", "content": "..." }] }`.
Roles are restricted to `system`, `user`, and `assistant`; content length is capped at 30,000 characters; the list is capped at 80 messages. Requires `AI_BASE_URL` and `AI_API_KEY` in the backend environment. Returns provider JSON or a structured error. Authentication and streaming are not implemented yet.
