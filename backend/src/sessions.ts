import { createHash, randomBytes } from 'node:crypto';
import type { Pool } from 'pg';

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export function createSessionToken(): string {
  return randomBytes(32).toString('base64url');
}

export function hashSessionToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}

export function sessionExpiry(now = Date.now()): Date {
  return new Date(now + SESSION_TTL_MS);
}

export async function cleanupInactiveSessions(pool: Pick<Pool, 'query'>): Promise<number> {
  const result = await pool.query(
    'DELETE FROM app_sessions WHERE expires_at <= now() OR revoked_at IS NOT NULL',
  );
  return result.rowCount ?? 0;
}
