import { readFile } from 'node:fs/promises';
import { Pool } from 'pg';
import { loadDatabaseUrl } from './config.js';

const pool = new Pool({ connectionString: loadDatabaseUrl() });

try {
  const migration = await readFile(new URL('../migrations/001_auth.sql', import.meta.url), 'utf8');
  await pool.query(migration);
  console.info('Database migrations applied.');
} finally {
  await pool.end();
}
