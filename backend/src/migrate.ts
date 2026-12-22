import { readFile, readdir } from 'node:fs/promises';
import { Pool } from 'pg';
import { loadDatabaseUrl } from './config.js';

const pool = new Pool({ connectionString: loadDatabaseUrl() });

try {
  const migrationsDir = new URL('../migrations/', import.meta.url);
  const files = (await readdir(migrationsDir)).filter((name) => /^\d+.*\.sql$/.test(name)).sort();
  for (const file of files) {
    const migration = await readFile(new URL(file, migrationsDir), 'utf8');
    await pool.query(migration);
  }
  console.info('Database migrations applied.');
} finally {
  await pool.end();
}
