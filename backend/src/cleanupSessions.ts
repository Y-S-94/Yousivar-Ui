import { Pool } from 'pg';
import { loadDatabaseUrl } from './config.js';
import { cleanupInactiveSessions } from './sessions.js';

const pool = new Pool({ connectionString: loadDatabaseUrl() });

try {
  const deleted = await cleanupInactiveSessions(pool);
  console.info(`Removed ${deleted} expired or revoked session(s).`);
} finally {
  await pool.end();
}
