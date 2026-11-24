import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import { CANONICAL_STOREFRONT_URL, resolveStorefrontUrl } from '../src/common/storefront-url';
import { entityPath, likePattern, SEO_ENTITY_TYPES } from '../src/modules/seo/entities/seo-entity-search.service';

describe('resolveStorefrontUrl', () => {
  it('uses the first configured variable and strips a trailing slash', () => {
    expect(resolveStorefrontUrl({ WEB_APP_URL: 'https://shop.example.com/' })).toBe('https://shop.example.com');
    expect(resolveStorefrontUrl({ WEB_URL: 'https://a.example.com', WEB_APP_URL: 'https://b.example.com' })).toBe('https://a.example.com');
  });

  it('falls back to the canonical site in production, never to localhost', () => {
    expect(resolveStorefrontUrl({ NODE_ENV: 'production' })).toBe(CANONICAL_STOREFRONT_URL);
    expect(resolveStorefrontUrl({ OPS_ENVIRONMENT: 'production' })).toBe(CANONICAL_STOREFRONT_URL);
    expect(resolveStorefrontUrl({ NODE_ENV: 'production', WEB_APP_URL: 'not a url' })).toBe(CANONICAL_STOREFRONT_URL);
  });

  it('reports nothing outside production when nothing is configured', () => {
    expect(resolveStorefrontUrl({ NODE_ENV: 'development' })).toBeNull();
    expect(resolveStorefrontUrl({})).toBeNull();
  });
});

describe('SEO entity search helpers', () => {
  it('builds the storefront path for every entity type', () => {
    expect(SEO_ENTITY_TYPES.map((t) => entityPath(t, 'My-Slug'))).toEqual([
      '/products/my-slug',
      '/categories/my-slug',
      '/brands/my-slug',
      '/collections/my-slug',
      '/blog/my-slug',
      '/pages/my-slug',
    ]);
  });

  it('matches typed wildcards literally', () => {
    expect(likePattern('  RC Car ')).toBe('%rc car%');
    expect(likePattern('100%_off')).toBe('%100\\%\\_off%');
  });
});

describe('boot self-heal for the SEO engine schema (migration 0031)', () => {
  const root = join(__dirname, '..', '..', '..');
  const migration = readFileSync(join(root, 'database', 'drizzle', '0031_seo_engine.sql'), 'utf8');
  const script = readFileSync(join(root, 'database', 'scripts', 'run-migrate.cjs'), 'utf8');

  it('replays 0031 at boot through the tolerant path', () => {
    expect(script).toContain("const SEO_ENGINE_MIGRATION = '0031_seo_engine.sql'");
    expect(script).toContain('tolerantDdl(readFileSync(seoEngine');
  });

  it('is safe to replay: additive and idempotent, with no data or destructive statements', () => {
    expect(migration).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|TRUNCATE)\b/i);
    const statements = migration
      .split(';')
      .map((s) => s.replace(/--.*$/gm, '').trim())
      .filter(Boolean);
    expect(statements.length).toBeGreaterThan(10);
    for (const s of statements) {
      expect(s, s.slice(0, 60)).toMatch(/^(CREATE TABLE IF NOT EXISTS|CREATE (UNIQUE )?INDEX IF NOT EXISTS|ALTER TABLE "[a-z_]+" ADD COLUMN IF NOT EXISTS)/);
    }
  });
});
