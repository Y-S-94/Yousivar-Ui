import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { fastifyServerOptions, loadConfig, loadDatabaseUrl } from './config.js';

describe('backend deployment configuration', () => {
  it('requires an explicit environment instead of defaulting to development', () => {
    const env = { DATABASE_URL: 'postgresql:///config_test' };
    assert.throws(() => loadConfig(env), /NODE_ENV is required/);
    assert.throws(() => loadDatabaseUrl(env), /NODE_ENV is required/);
  });

  it('requires a database URL instead of inventing a local credential or database', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'test' }), /DATABASE_URL is required/);
  });

  it('requires trusted ingress proxy addresses in production', () => {
    assert.throws(() => loadConfig({ NODE_ENV: 'production', DATABASE_URL: 'postgresql:///config_test' }), /TRUST_PROXY_CIDRS/);
  });

  it('closes production registration by default and requires an explicit boolean to override it', () => {
    const production = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql:///config_test?sslmode=verify-full',
      TRUST_PROXY_CIDRS: '10.0.0.8',
    };
    assert.equal(loadConfig(production).featureFlags.registrationEnabled, false);
    assert.equal(loadConfig({ ...production, REGISTRATION_ENABLED: 'true' }).featureFlags.registrationEnabled, true);
    assert.equal(loadConfig({ NODE_ENV: 'test', DATABASE_URL: 'postgresql:///config_test' }).featureFlags.registrationEnabled, true);
    assert.throws(() => loadConfig({ ...production, REGISTRATION_ENABLED: 'yes' }), /must be true or false/);
  });

  it('requires PostgreSQL certificate and hostname verification in production', () => {
    assert.throws(() => loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql:///config_test',
      TRUST_PROXY_CIDRS: '10.0.0.8',
    }), /sslmode=verify-full/);
  });

  it('accepts exact HTTPS browser origins and scopes forwarded headers to configured proxies', () => {
    const config = loadConfig({
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql:///config_test?sslmode=verify-full',
      TRUST_PROXY_CIDRS: '10.0.0.8,10.0.0.9',
      CORS_ORIGINS: 'https://app.example.test',
      AI_BASE_URL: 'https://provider.example.test/v1',
    });
    assert.deepEqual(config.corsOrigins, ['https://app.example.test']);
    assert.deepEqual(fastifyServerOptions(config).trustProxy, ['10.0.0.8', '10.0.0.9']);
  });

  it('rejects insecure or non-origin CORS configuration in production', () => {
    const base = {
      NODE_ENV: 'production',
      DATABASE_URL: 'postgresql:///config_test?sslmode=verify-full',
      TRUST_PROXY_CIDRS: '10.0.0.8',
    };
    assert.throws(() => loadConfig({ ...base, CORS_ORIGINS: 'http://app.example.test' }), /HTTPS origins/);
    assert.throws(() => loadConfig({ ...base, CORS_ORIGINS: 'https://app.example.test/path' }), /exact HTTPS origins/);
    assert.throws(() => loadConfig({ ...base, AI_BASE_URL: 'http://provider.example.test/v1' }), /HTTPS in production/);
  });

  it('rejects provider URLs that embed user credentials or fragments', () => {
    assert.throws(() => loadConfig({
      NODE_ENV: 'development',
      DATABASE_URL: 'postgresql:///config_test',
      AI_BASE_URL: 'https://user:pass@provider.example.test/v1',
    }), /must not contain credentials/);
  });
});
