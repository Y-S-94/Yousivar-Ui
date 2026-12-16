import Fastify from 'fastify';
import rateLimit from '@fastify/rate-limit';
import { z } from 'zod';

const app = Fastify({ logger: { redact: ['req.headers.authorization'] } });
await app.register(rateLimit, { max: 30, timeWindow: '1 minute' });

app.get('/health', async () => ({ status: 'ok', service: 'YOUSIVAR–Ω API' }));

const chatSchema = z.object({
  model: z.string().min(1).max(120),
  messages: z.array(z.object({ role: z.enum(['system', 'user', 'assistant']), content: z.string().min(1).max(30_000) })).min(1).max(80),
});

app.post('/api/v1/ai/chat', async (request, reply) => {
  const parsed = chatSchema.safeParse(request.body);
  if (!parsed.success) return reply.code(400).send({ error: 'invalid_request', details: parsed.error.flatten() });
  const baseUrl = process.env.AI_BASE_URL;
  const apiKey = process.env.AI_API_KEY;
  if (!baseUrl || !apiKey) return reply.code(503).send({ error: 'provider_not_configured' });

  try {
    const response = await fetch(`${baseUrl.replace(/\/$/, '')}/chat/completions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ...parsed.data, stream: false }),
      signal: AbortSignal.timeout(60_000),
    });
    if (!response.ok) return reply.code(502).send({ error: 'provider_error', status: response.status });
    return reply.send(await response.json());
  } catch {
    request.log.warn('AI provider request failed');
    return reply.code(502).send({ error: 'provider_unavailable' });
  }
});

const port = Number(process.env.PORT ?? 8080);
await app.listen({ port, host: process.env.HOST ?? '0.0.0.0' });
