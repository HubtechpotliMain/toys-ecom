import { describe, expect, it } from 'vitest';
import type { SearchView } from '@repo/types';
import { capSnapshot, readListSnapshot, SNAPSHOT_MAX_ITEMS, SNAPSHOT_TTL_MS, writeListSnapshot } from '../plp-snapshot';

const mk = (n: number) => Array.from({ length: n }, (_, i) => ({ id: `p${i + 1}` }) as unknown as SearchView);
const marks = (pages: number, limit: number, startPage = 1) => Array.from({ length: pages }, (_, i) => ({ page: startPage + i, index: i * limit }));

function memoryStore(quotaChars = Infinity) {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      if (v.length > quotaChars) throw new Error('QuotaExceededError');
      data.set(k, v);
    },
    removeItem: (k: string) => void data.delete(k),
  };
}

describe('list snapshot', () => {
  it('round-trips what was loaded', () => {
    const store = memoryStore();
    const snap = { items: mk(80), nextPage: 3, hasMore: true, startPage: 1, batches: marks(2, 40), scrollY: 4200, limit: 40 };
    expect(writeListSnapshot('k', snap, store)).toBe(true);
    const back = readListSnapshot('k', store)!;
    expect(back.items).toHaveLength(80);
    expect(back).toMatchObject({ nextPage: 3, hasMore: true, startPage: 1, scrollY: 4200 });
    expect(back.batches).toEqual(marks(2, 40));
  });

  it('never keeps more than 300 products, and cuts on whole pages so paging stays right', () => {
    const store = memoryStore();
    // 12 pages of 40 = 480 products loaded.
    writeListSnapshot('k', { items: mk(480), nextPage: 13, hasMore: true, startPage: 1, batches: marks(12, 40), scrollY: 30_000, limit: 40 }, store);
    const back = readListSnapshot('k', store)!;
    expect(back.items).toHaveLength(280); // 7 whole pages of 40
    expect(back.items.length).toBeLessThanOrEqual(SNAPSHOT_MAX_ITEMS);
    expect(back.nextPage).toBe(8);
    expect(back.hasMore).toBe(true);
    expect(back.batches).toEqual(marks(7, 40));
  });

  it('keeps the true end of a list that fits', () => {
    const fits = capSnapshot({ items: mk(96), nextPage: 5, hasMore: false, startPage: 1, batches: marks(4, 24), scrollY: 0 }, 24);
    expect(fits.items).toHaveLength(96);
    expect(fits.hasMore).toBe(false);
  });

  it('cuts on a batch boundary even when a batch was short (duplicates dropped)', () => {
    // Page 2 added only 38 new products.
    const batches = [
      { page: 1, index: 0 },
      { page: 2, index: 40 },
      { page: 3, index: 78 },
      { page: 4, index: 118 },
    ];
    const cut = capSnapshot({ items: mk(158), nextPage: 5, hasMore: true, startPage: 1, batches, scrollY: 0 }, 40, 100);
    // Two pages kept: everything before page 3 starts.
    expect(cut.items).toHaveLength(78);
    expect(cut.nextPage).toBe(3);
    expect(cut.batches).toEqual(batches.slice(0, 2));
  });

  it('respects a list that started on a later page', () => {
    const cut = capSnapshot({ items: mk(200), nextPage: 8, hasMore: true, startPage: 3, batches: marks(5, 40, 3), scrollY: 0 }, 40, 120);
    expect(cut.items).toHaveLength(120);
    expect(cut.nextPage).toBe(6);
    expect(cut.startPage).toBe(3);
  });

  it('falls back to a shorter list when the store is nearly full, and gives up quietly when it is full', () => {
    const items = mk(300);
    const snap = { items, nextPage: 9, hasMore: true, startPage: 1, batches: marks(8, 40), scrollY: 0, limit: 40 };
    const tight = memoryStore(JSON.stringify(items.slice(0, 130)).length + 200);
    expect(writeListSnapshot('k', snap, tight)).toBe(true);
    expect(readListSnapshot('k', tight)!.items).toHaveLength(120);

    const full = memoryStore(10);
    full.data.set('k', 'stale');
    expect(writeListSnapshot('k', snap, full)).toBe(false);
    // A stale snapshot is not left behind to be restored later.
    expect(full.data.has('k')).toBe(false);
  });

  it('expires after 30 minutes', () => {
    const store = memoryStore();
    writeListSnapshot('k', { items: mk(80), nextPage: 3, hasMore: true, startPage: 1, batches: marks(2, 40), scrollY: 0, limit: 40 }, store);
    expect(readListSnapshot('k', store, Date.now() + SNAPSHOT_TTL_MS - 1000)).not.toBeNull();
    expect(readListSnapshot('k', store, Date.now() + SNAPSHOT_TTL_MS + 1)).toBeNull();
  });

  it('survives no storage, rubbish, and a snapshot written before pages were recorded', () => {
    expect(writeListSnapshot('k', { items: mk(2), nextPage: 2, hasMore: false, startPage: 1, batches: [], scrollY: 0, limit: 40 }, null)).toBe(false);
    expect(readListSnapshot('k', null)).toBeNull();
    const store = memoryStore();
    store.data.set('bad', '{not json');
    store.data.set('empty', JSON.stringify({ items: [], at: Date.now() }));
    store.data.set('old', JSON.stringify({ items: mk(8), nextPage: 3, hasMore: true, scrollY: 10, at: Date.now() }));
    expect(readListSnapshot('bad', store)).toBeNull();
    expect(readListSnapshot('empty', store)).toBeNull();
    expect(readListSnapshot('old', store)).toMatchObject({ startPage: 1, nextPage: 3, batches: [{ page: 1, index: 0 }] });
  });
});
