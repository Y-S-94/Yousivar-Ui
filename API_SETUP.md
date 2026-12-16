# API setup

The backend is a Fastify gateway for an OpenAI-compatible chat endpoint. It fails closed with `provider_not_configured` when credentials are absent; there is no fabricated AI response or production mock login.

1. Install Node.js 20 or newer.
2. In `backend/`, run `npm install`.
3. Set `AI_BASE_URL` to the provider's API root and `AI_API_KEY` in the backend process environment. Never place the key in Android resources or source control.
4. Optionally set `PORT` (default 8080) and `HOST` (default 0.0.0.0).
5. Run `npm run dev`; health endpoint is `/health`, chat endpoint is `POST /api/v1/ai/chat`.

Before production, place the service behind HTTPS, add real authentication/authorization, persistent user data, streaming transport, provider-specific adapters, and operational monitoring. The current endpoint is rate-limited and validates payloads but is not a complete authenticated production API.
