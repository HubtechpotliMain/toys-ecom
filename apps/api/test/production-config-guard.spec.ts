import { describe, expect, it, beforeEach, afterEach } from 'vitest';
import { AppConfigService } from '../src/config/config.service';

/**
 * Configuration that is right locally and silently wrong in production.
 *
 * Every setting checked here has a schema default, so leaving it unset passes
 * validation: the service starts, reports healthy, and behaves incorrectly in a
 * way only visible from outside. A production API on `redis://localhost:6379`
 * serves cache from a per-process Map, rate-limits nothing across instances and
 * runs no background jobs, while `/health/live` stays green so nothing ever
 * restarts it. Cashfree left on `sandbox` charges real orders against a gateway
 * that never settles them.
 *
 * Refusing to boot is the better failure. These tests pin which settings are
 * fatal and which only warn, because that line is a judgement call and should
 * not move by accident.
 */

const PROD_BASE: Record<string, string> = {
  NODE_ENV: 'production',
  JWT_ACCESS_SECRET: 'a'.repeat(40),
  JWT_REFRESH_SECRET: 'b'.repeat(40),
  JWT_ADMIN_SECRET: 'c'.repeat(40),
  REDIS_URL: 'redis://default:pw@redis.railway.internal:6379',
  CORS_ORIGINS: 'https://www.khilonajunction.com,https://admin.khilonajunction.com',
  API_URL: 'https://api.khilonajunction.com',
  WEB_URL: 'https://www.khilonajunction.com',
  CAPTCHA_PROVIDER: 'turnstile',
  VIRUS_SCAN_PROVIDER: 'clamav',
};

function serviceWith(overrides: Record<string, string | undefined>) {
  const env: Record<string, string | undefined> = { ...PROD_BASE, ...overrides };
  for (const [k, v] of Object.entries(env)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  // The Nest ConfigService surface the class actually uses.
  const config = {
    get: (key: string) => env[key],
  } as never;
  return new AppConfigService(config);
}

describe('production configuration guard', () => {
  const saved = { ...process.env };

  beforeEach(() => {
    for (const key of Object.keys(PROD_BASE)) delete process.env[key];
    delete process.env['STOREFRONT_URL'];
  });

  afterEach(() => {
    process.env = { ...saved };
  });

  it('starts when production is configured correctly', () => {
    expect(() => serviceWith({}).assertProductionSecrets()).not.toThrow();
  });

  it('refuses to start with Redis pointed at localhost', () => {
    expect(() =>
      serviceWith({ REDIS_URL: 'redis://localhost:6379' }).assertProductionSecrets(),
    ).toThrow(/REDIS_URL points at localhost/);
  });

  it('refuses to start with the localhost CORS default', () => {
    expect(() =>
      serviceWith({
        CORS_ORIGINS: 'http://localhost:3000,http://localhost:3002',
      }).assertProductionSecrets(),
    ).toThrow(/CORS_ORIGINS/);
  });

  it('refuses to start with the localhost API_URL default', () => {
    expect(() =>
      serviceWith({ API_URL: 'http://localhost:3001' }).assertProductionSecrets(),
    ).toThrow(/API_URL/);
  });

  it('refuses to take real payments against the sandbox gateway', () => {
    expect(() =>
      serviceWith({
        CASHFREE_APP_ID: 'live-app-id',
        CASHFREE_ENV: 'sandbox',
      }).assertProductionSecrets(),
    ).toThrow(/CASHFREE_ENV/);
  });

  it('does not object to sandbox when Cashfree is not configured at all', () => {
    // A deployment without payments configured is a legitimate state; only the
    // combination of real credentials and a sandbox target is dangerous.
    expect(() =>
      serviceWith({ CASHFREE_APP_ID: undefined, CASHFREE_ENV: 'sandbox' }).assertProductionSecrets(),
    ).not.toThrow();
  });

  it('reports every problem at once rather than one per restart', () => {
    try {
      serviceWith({
        REDIS_URL: 'redis://localhost:6379',
        API_URL: 'http://localhost:3001',
      }).assertProductionSecrets();
      throw new Error('expected assertProductionSecrets to throw');
    } catch (err) {
      const message = (err as Error).message;
      expect(message).toContain('REDIS_URL');
      expect(message).toContain('API_URL');
    }
  });

  it('warns rather than fails on a stubbed CAPTCHA', () => {
    // Genuinely optional: the app works without it, so blocking a deploy would
    // be too aggressive. It still must not pass unremarked.
    expect(() =>
      serviceWith({ CAPTCHA_PROVIDER: 'stub' }).assertProductionSecrets(),
    ).not.toThrow();
  });

  it('warns rather than fails on unset storefront URLs', () => {
    expect(() =>
      serviceWith({ WEB_URL: undefined }).assertProductionSecrets(),
    ).not.toThrow();
  });

  it('starts anyway under an explicit override', () => {
    // A guard added to a running service must not become an outage the
    // operator cannot clear. The override is deliberate and logged, unlike the
    // silent defaults it covers.
    process.env['ALLOW_UNSAFE_PRODUCTION_CONFIG'] = 'true';
    try {
      expect(() =>
        serviceWith({ REDIS_URL: 'redis://localhost:6379' }).assertProductionSecrets(),
      ).not.toThrow();
    } finally {
      delete process.env['ALLOW_UNSAFE_PRODUCTION_CONFIG'];
    }
  });

  it('does not let the override bypass the secret checks', () => {
    // Config defaults are recoverable; a production instance signing admin
    // tokens with the customer secret is not.
    process.env['ALLOW_UNSAFE_PRODUCTION_CONFIG'] = 'true';
    try {
      expect(() =>
        serviceWith({ JWT_ADMIN_SECRET: PROD_BASE.JWT_ACCESS_SECRET }).assertProductionSecrets(),
      ).toThrow(/JWT_ADMIN_SECRET/);
    } finally {
      delete process.env['ALLOW_UNSAFE_PRODUCTION_CONFIG'];
    }
  });

  it('checks nothing outside production', () => {
    // Localhost everything is exactly right in development.
    expect(() =>
      serviceWith({
        NODE_ENV: 'development',
        REDIS_URL: 'redis://localhost:6379',
        API_URL: 'http://localhost:3001',
        CORS_ORIGINS: 'http://localhost:3000',
      }).assertProductionSecrets(),
    ).not.toThrow();
  });
});
