import { loadConfig } from './config.js';
import { createApi } from './server.js';

const config = loadConfig();
const app = await createApi(config);
const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? '0.0.0.0';

if (!Number.isInteger(port) || port < 1 || port > 65_535) throw new Error('PORT must be a valid TCP port');

try {
  await app.listen({ port, host });
} catch (error) {
  app.log.error({ errorName: error instanceof Error ? error.name : 'unknown' }, 'Backend failed to start');
  await app.close();
  process.exitCode = 1;
}
