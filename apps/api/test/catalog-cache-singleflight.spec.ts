import { describe, expect, it, beforeEach, vi } from 'vitest';
import { CatalogCacheService } from '../src/modules/catalog/catalog-cache.service';
import { ProductViewTrackingService } from '../src/modules/catalog/product-view-tracking.service';

/**
 * Two hot-path behaviours that the PDP rework depends on:
 *
 *  - the catalog cache must collapse concurrent misses into one build, or every
 *    60s TTL boundary becomes a thundering herd on the busiest category;
 *  - product-view side effects must be buffered rather than written per
 *    request, since the old code took a row-level write lock on the widest
 *    table in the schema on the hottest read path.
 */

function fakeRedis() {
  const store = new Map<string, unknown>();
  return {
    store,
    getJson: vi.fn(async (k: string) => (store.has(k) ? store.get(k) : null)),
    setJson: vi.fn(async (k: string, v: unknown) => {
      store.set(k, v);
    }),
  };
}

const noopCacheEngine = { recordCacheAccess: vi.fn() };

describe('CatalogCacheService single-flight', () => {
  let redis: ReturnType<typeof fakeRedis>;
  let cache: CatalogCacheService;

  beforeEach(() => {
    redis = fakeRedis();
    noopCacheEngine.recordCacheAccess.mockClear();
    cache = new CatalogCacheService(redis as never, noopCacheEngine as never);
  });

  it('collapses concurrent misses on the same key into a single build', async () => {
    let builds = 0;
    const build = async () => {
      builds += 1;
      await new Promise((r) => setTimeout(r, 20));
      return { value: 'built' };
    };

    const results = await Promise.all([
      cache.getOrSet('pdp:train', 60, build),
      cache.getOrSet('pdp:train', 60, build),
      cache.getOrSet('pdp:train', 60, build),
      cache.getOrSet('pdp:train', 60, build),
    ]);

    expect(builds).toBe(1);
    expect(results.every((r) => r.value === 'built')).toBe(true);
    expect(redis.setJson).toHaveBeenCalledTimes(1);
  });

  it('does not collapse different keys', async () => {
    let builds = 0;
    const build = async () => {
      builds += 1;
      return { n: builds };
    };
    await Promise.all([cache.getOrSet('a', 60, build), cache.getOrSet('b', 60, build)]);
    expect(builds).toBe(2);
  });

  it('serves the cached value without rebuilding', async () => {
    let builds = 0;
    const build = async () => {
      builds += 1;
      return { value: builds };
    };
    await cache.getOrSet('pdp:train', 60, build);
    const second = await cache.getOrSet('pdp:train', 60, build);
    expect(builds).toBe(1);
    expect(second.value).toBe(1);
  });

  it('does not poison the key when a build fails', async () => {
    let attempt = 0;
    const flaky = async () => {
      attempt += 1;
      if (attempt === 1) throw new Error('db down');
      return { ok: true };
    };

    await expect(cache.getOrSet('pdp:train', 60, flaky)).rejects.toThrow('db down');
    // The next caller must retry, not await the rejected promise.
    await expect(cache.getOrSet('pdp:train', 60, flaky)).resolves.toEqual({ ok: true });
    expect(attempt).toBe(2);
  });

  it('still serves from the fetcher when Redis reads throw', async () => {
    redis.getJson.mockRejectedValue(new Error('circuit open'));
    const result = await cache.getOrSet('pdp:train', 60, async () => ({ value: 'db' }));
    expect(result).toEqual({ value: 'db' });
  });
});

describe('ProductViewTrackingService', () => {
  function build() {
    const executed: string[] = [];
    const inserted: Array<{ rows: unknown[] }> = [];
    const db = {
      execute: vi.fn(async (q: unknown) => {
        executed.push(String((q as { queryChunks?: unknown }) ? 'sql' : 'sql'));
        return [];
      }),
      insert: vi.fn(() => ({
        values: (rows: unknown[]) => ({
          onConflictDoUpdate: async () => {
            inserted.push({ rows });
          },
        }),
      })),
    };
    const svc = new ProductViewTrackingService({ db } as never);
    return { svc, db, executed, inserted };
  }

  it('records views without touching the database', () => {
    const { svc, db } = build();
    svc.recordView('p1', 'user-1');
    svc.recordView('p1', 'user-1');
    svc.recordView('p2');
    expect(db.execute).not.toHaveBeenCalled();
    expect(db.insert).not.toHaveBeenCalled();
    expect(svc.pending.counts).toBe(2);
  });

  it('collapses repeat views by the same visitor into one upsert row', async () => {
    const { svc, inserted } = build();
    for (let i = 0; i < 25; i++) svc.recordView('p1', 'user-1');
    expect(svc.pending.visitors).toBe(1);
    await svc.flush();
    expect(inserted).toHaveLength(1);
    expect(inserted[0]?.rows).toHaveLength(1);
  });

  it('aggregates counts per product and issues one batched update', async () => {
    const { svc, db } = build();
    for (let i = 0; i < 50; i++) svc.recordView('p1');
    for (let i = 0; i < 30; i++) svc.recordView('p2');
    await svc.flush();
    // One statement for the whole window, not 80.
    expect(db.execute).toHaveBeenCalledTimes(1);
  });

  it('keeps signed-in and guest rows in separate upserts', async () => {
    const { svc, inserted } = build();
    svc.recordView('p1', 'user-1');
    svc.recordView('p2', undefined, 'guest-9');
    await svc.flush();
    expect(inserted).toHaveLength(2);
  });

  it('clears the buffer after flushing so nothing is double-counted', async () => {
    const { svc, db } = build();
    svc.recordView('p1', 'user-1');
    await svc.flush();
    expect(svc.pending).toEqual({ counts: 0, visitors: 0 });
    db.execute.mockClear();
    await svc.flush();
    expect(db.execute).not.toHaveBeenCalled();
  });

  it('ignores an anonymous view for recently-viewed but still counts it', async () => {
    const { svc, inserted } = build();
    svc.recordView('p1');
    expect(svc.pending).toEqual({ counts: 1, visitors: 0 });
    await svc.flush();
    expect(inserted).toHaveLength(0);
  });

  it('survives a database error without losing the next window', async () => {
    const { svc, db } = build();
    db.execute.mockRejectedValueOnce(new Error('deadlock'));
    svc.recordView('p1');
    await expect(svc.flush()).resolves.toBeUndefined();
    svc.recordView('p2');
    await expect(svc.flush()).resolves.toBeUndefined();
  });
});
