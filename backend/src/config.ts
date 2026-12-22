import type { FastifyServerOptions } from 'fastify';
import { randomUUID } from 'node:crypto';

export interface FeatureFlags {
  registrationEnabled: boolean;
}

export interface AppConfig {
  nodeEnv: 'development' | 'test' | 'production';
  databaseUrl: string;
  aiBaseUrl?: string;
  aiApiKey?: string;
  corsOrigins: string[];
  trustedProxyCidrs: string[];
  requestLimit: number;
  authLimit: number;
  authWindowMs: number;
  featureFlags: FeatureFlags;
}

type NodeEnvironment = AppConfig['nodeEnv'];

function required(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key]?.trim();
  if (!value) throw new Error(`${key} is required`);
  return value;
}

function loadNodeEnvironment(env: NodeJS.ProcessEnv): NodeEnvironment {
  const nodeEnv = required(env, 'NODE_ENV');
  if (nodeEnv !== 'development' && nodeEnv !== 'test' && nodeEnv !== 'production') {
    throw new Error('NODE_ENV must be development, test, or production');
  }
  return nodeEnv;
}

function parseBooleanFlag(raw: string | undefined, fallback: boolean, key: string): boolean {
  const value = raw?.trim().toLowerCase();
  if (!value) return fallback;
  if (value === 'true') return true;
  if (value === 'false') return false;
  throw new Error(`${key} must be true or false`);
}

function validateDatabaseUrl(value: string, production: boolean): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error('DATABASE_URL must be a PostgreSQL connection URL');
  }
  if (parsed.protocol !== 'postgres:' && parsed.protocol !== 'postgresql:') {
    throw new Error('DATABASE_URL must use the PostgreSQL protocol');
  }
  if (production && parsed.searchParams.get('sslmode') !== 'verify-full') {
    throw new Error('Production DATABASE_URL must enable sslmode=verify-full');
  }
  return value;
}

export function loadDatabaseUrl(env: NodeJS.ProcessEnv = process.env): string {
  const nodeEnv = loadNodeEnvironment(env);
  return validateDatabaseUrl(required(env, 'DATABASE_URL'), nodeEnv === 'production');
}

function parseOrigins(raw: string | undefined, production: boolean): string[] {
  if (!raw?.trim()) return [];
  const origins = raw.split(',').map((part) => part.trim()).filter(Boolean);
  for (const origin of origins) {
    let parsed: URL;
    try {
      parsed = new URL(origin);
    } catch {
      throw new Error('CORS_ORIGINS must contain exact origins');
    }
    if (parsed.origin !== origin || (production && parsed.protocol !== 'https:')) {
      throw new Error('CORS_ORIGINS must contain exact HTTPS origins in production');
    }
  }
  return [...new Set(origins)];
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const nodeEnv = loadNodeEnvironment(env);
  const production = nodeEnv === 'production';
  const trustedProxyCidrs = (env.TRUST_PROXY_CIDRS ?? '').split(',').map((part) => part.trim()).filter(Boolean);
  if (production && trustedProxyCidrs.length === 0) {
    throw new Error('Production requires trusted TRUST_PROXY_CIDRS for TLS termination at the ingress');
  }

  const aiBaseUrl = env.AI_BASE_URL?.trim() || undefined;
  if (aiBaseUrl) {
    let parsed: URL;
    try {
      parsed = new URL(aiBaseUrl);
    } catch {
      throw new Error('AI_BASE_URL must be an absolute URL');
    }
    if (!['http:', 'https:'].includes(parsed.protocol) || (production && parsed.protocol !== 'https:')) {
      throw new Error('AI_BASE_URL must use HTTPS in production');
    }
    if (parsed.username || parsed.password || parsed.hash) throw new Error('AI_BASE_URL must not contain credentials or a fragment');
  }

  const requestLimit = Number(env.API_RATE_LIMIT ?? 30);
  const authLimit = Number(env.AUTH_RATE_LIMIT ?? 5);
  const authWindowMs = Number(env.AUTH_RATE_WINDOW_MS ?? 15 * 60 * 1000);
  if (![requestLimit, authLimit, authWindowMs].every(Number.isSafeInteger) || requestLimit < 1 || authLimit < 1 || authWindowMs < 1000) {
    throw new Error('Rate limit settings must be positive integers');
  }

  return {
    nodeEnv,
    databaseUrl: loadDatabaseUrl(env),
    aiBaseUrl,
    aiApiKey: env.AI_API_KEY?.trim() || undefined,
    corsOrigins: parseOrigins(env.CORS_ORIGINS, production),
    trustedProxyCidrs,
    requestLimit,
    authLimit,
    authWindowMs,
    featureFlags: {
      registrationEnabled: parseBooleanFlag(env.REGISTRATION_ENABLED, !production, 'REGISTRATION_ENABLED'),
    },
  };
}

export function fastifyServerOptions(config: AppConfig): FastifyServerOptions {
  const options: FastifyServerOptions = {
    requestIdHeader: false,
    genReqId: () => randomUUID(),
    bodyLimit: 2_500_000,
    logger: {
      redact: ['req.headers.authorization', 'req.headers.cookie'],
    },
  };
  if (config.trustedProxyCidrs.length > 0) options.trustProxy = config.trustedProxyCidrs;
  return options;
}
