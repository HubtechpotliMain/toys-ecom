import { describe, expect, it, vi } from 'vitest';
import { SeoService } from '../src/modules/seo/seo.service';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const { ensureCriticalSchema } = require('../../../database/scripts/run-migrate.cjs');

// Live 2026-10-31: GET /v1/seo/redirect answered 500 for every path without a
// redirect row, because the slug_history fallback queried a table the
// production journal never created (0031 skipped).

function service(repo: Record<string, unknown>) {
  const redis = { getJson: vi.fn().mockResolvedValue(null), setJson: vi.fn().mockResolvedValue(undefined) };
  const svc = new SeoService(repo as never, redis as never, {} as never, {} as never, {} as never, {} as never, {} as never, {} as never);
  return { svc, redis };
}

describe('redirect resolver', () => {
  it('answers "no redirect" instead of throwing when the slug-history lookup fails', async () => {
    const { svc } = service({
      findRedirect: vi.fn().mockResolvedValue([]),
      findByHistoricalSlug: vi.fn().mockRejectedValue(new Error('relation "slug_history" does not exist')),
    });
    await expect(svc.resolveRedirect('/products/does-not-exist')).resolves.toBeNull();
  });

  it('still prefers an explicit redirect row', async () => {
    const row = { fromPath: '/categories/barbie-dolls', toPath: '/categories/fashion-dolls', statusCode: 301, isActive: true };
    const findByHistoricalSlug = vi.fn();
    const { svc } = service({
      findRedirect: vi.fn().mockResolvedValue([row]),
      incrementRedirectHit: vi.fn().mockResolvedValue(undefined),
      findByHistoricalSlug,
    });
    await expect(svc.resolveRedirect('/categories/barbie-dolls')).resolves.toEqual(row);
    expect(findByHistoricalSlug).not.toHaveBeenCalled();
  });

  it('still resolves a renamed slug from history when the table exists', async () => {
    const { svc, redis } = service({
      findRedirect: vi.fn().mockResolvedValue([]),
      findByHistoricalSlug: vi.fn().mockResolvedValue([{ redirectedTo: '/brands/khilona-junction' }]),
    });
    const res = await svc.resolveRedirect('/brands/old-name');
    expect(res).toMatchObject({ toPath: '/brands/khilona-junction', statusCode: 301, source: 'slug_history' });
    expect(redis.setJson).toHaveBeenCalled();
  });
});

describe('boot-time schema guarantee', () => {
  it('creates slug_history (and its indexes) on every boot, idempotently', async () => {
    const statements: string[] = [];
    const client = { unsafe: vi.fn(async (sql: string) => { statements.push(sql); return []; }) };
    await ensureCriticalSchema(client, '/nonexistent-migrations-folder');
    const all = statements.join('\n');
    expect(all).toMatch(/CREATE TABLE IF NOT EXISTS "slug_history"/);
    expect(all).toMatch(/CREATE INDEX IF NOT EXISTS "idx_slug_history_entity"/);
    expect(all).toMatch(/CREATE INDEX IF NOT EXISTS "idx_slug_history_slug"/);
  });
});
