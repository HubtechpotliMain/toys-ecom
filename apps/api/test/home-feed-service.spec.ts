import { BadRequestException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { decodeCursor, encodeCursor, FEED_VERSION } from '../src/modules/cx/feed/home-feed';
import { HomeFeedService } from '../src/modules/cx/feed/home-feed.service';

interface Row {
  id: string;
  categoryId: string;
  views: number;
  created: number;
  discount: number;
  stock: boolean;
}

/** 120 products in 6 categories; every tenth is out of stock. */
const ROWS: Row[] = Array.from({ length: 120 }, (_, i) => ({
  id: `p${String(i).padStart(3, '0')}`,
  categoryId: `cat${i % 6}`,
  views: (i * 37) % 101,
  created: (i * 53) % 113,
  discount: (i * 17) % 61,
  stock: i % 10 !== 9,
}));

function make(options: { views?: string[] | Error; rows?: Row[] } = {}) {
  let rows = options.rows ?? ROWS;
  const listProducts = vi.fn(async (f: { sort?: string; inStockOnly?: boolean; productIds?: string[]; limit: number }) => {
    let out = rows.slice();
    if (f.productIds) return out.filter((r) => f.productIds!.includes(r.id));
    if (f.inStockOnly) out = out.filter((r) => r.stock);
    const key = f.sort === 'popular' ? 'views' : f.sort === 'discount' ? 'discount' : 'created';
    return out.sort((a, b) => b[key] - a[key] || a.id.localeCompare(b.id)).slice(0, f.limit);
  });
  const mapToCardViews = vi.fn(async (r: Row[]) => r.map((x) => ({ id: x.id })));
  const listBrowse = vi.fn(async () => {
    if (options.views instanceof Error) throw options.views;
    return (options.views ?? []).map((entityId) => ({ entityId }));
  });
  const service = new HomeFeedService({ listProducts, mapToCardViews } as never, { listBrowse } as never);
  return { service, listProducts, mapToCardViews, listBrowse, setRows: (r: Row[]) => (rows = r) };
}

const NOW = Date.parse('2026-11-26T06:00:00Z');
const ids = (page: { items: Array<{ id: string }> }) => page.items.map((i) => i.id);
/** Enough views of two categories to count as an interest. */
const VIEWS = ['p000', 'p006', 'p012', 'p001', 'p007'];

describe('HomeFeedService', () => {
  it('serves the whole shop once, page by page, each page only needing the cursor of the one before', async () => {
    const { service } = make();
    const seen: string[] = [];
    let cursor: string | undefined;
    for (let guard = 0; guard < 20; guard++) {
      const page = await service.getPage({ cursor, personal: false }, NOW);
      seen.push(...ids(page));
      expect(page.total).toBe(120);
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    expect(seen).toHaveLength(120);
    expect(new Set(seen).size).toBe(120);
    // The ones that cannot be bought are the last twelve.
    expect(seen.slice(-12).every((id) => Number(id.slice(1)) % 10 === 9)).toBe(true);
  });

  it('returns 24 by default, the size asked for up to 48, and a cursor that says only where it is', async () => {
    const { service } = make();
    const first = await service.getPage({ personal: false }, NOW);
    expect(first.items).toHaveLength(24);
    expect(decodeCursor(first.nextCursor)).toEqual({ v: FEED_VERSION, s: '20261126', p: 24 });
    expect((await service.getPage({ personal: false, limit: '500' }, NOW)).items).toHaveLength(48);
    expect((await service.getPage({ personal: false, limit: '5' }, NOW)).items).toHaveLength(5);
  });

  it('refuses a cursor it did not issue', async () => {
    const { service, listProducts } = make();
    for (const cursor of ['garbage!', encodeCursor({ v: 7, s: '20261126', p: 0 }), 'A'.repeat(300)]) {
      await expect(service.getPage({ cursor, personal: false }, NOW)).rejects.toBeInstanceOf(BadRequestException);
    }
    // Refused before any work is done.
    expect(listProducts).not.toHaveBeenCalled();
  });

  it('ends cleanly past the end', async () => {
    const { service } = make();
    const page = await service.getPage({ cursor: encodeCursor({ v: FEED_VERSION, s: '20261126', p: 5000 }), personal: false }, NOW);
    expect(page.items).toEqual([]);
    expect(page.nextCursor).toBeNull();
  });

  it('keeps yesterday’s order for a shopper still scrolling yesterday’s list', async () => {
    const { service } = make();
    const first = await service.getPage({ personal: false }, NOW);
    const nextDay = NOW + 24 * 60 * 60 * 1000;
    const second = await service.getPage({ cursor: first.nextCursor!, personal: false }, nextDay);
    expect(decodeCursor(second.nextCursor)!.s).toBe('20261126');
    expect(ids(second).some((id) => ids(first).includes(id))).toBe(false);
  });

  it('reads the catalogue for its pools once in five minutes, however many shoppers ask at once', async () => {
    const { service, listProducts } = make();
    await Promise.all(Array.from({ length: 10 }, () => service.getPage({ personal: false }, NOW)));
    const poolReads = () => listProducts.mock.calls.filter(([f]) => !f.productIds).length;
    expect(poolReads()).toBe(4);
    await service.getPage({ personal: false, limit: '12' }, NOW + 4 * 60 * 1000);
    expect(poolReads()).toBe(4);
    await service.getPage({ personal: false }, NOW + 6 * 60 * 1000);
    expect(poolReads()).toBe(8);
  });

  it('answers the same shared page from memory for a minute', async () => {
    const { service, mapToCardViews } = make();
    const a = await service.getPage({ personal: false }, NOW);
    const b = await service.getPage({ personal: false }, NOW + 30_000);
    expect(b).toBe(a);
    expect(mapToCardViews).toHaveBeenCalledTimes(1);
    await service.getPage({ personal: false }, NOW + 61_000);
    expect(mapToCardViews).toHaveBeenCalledTimes(2);
  });

  it('keeps serving the previous pools when a rebuild fails', async () => {
    const { service, listProducts } = make();
    const before = await service.getPage({ personal: false }, NOW);
    listProducts.mockRejectedValueOnce(new Error('db down'));
    const later = await service.getPage({ personal: false, limit: '6' }, NOW + 6 * 60 * 1000);
    expect(ids(later)).toEqual(ids(before).slice(0, 6));
  });

  describe('personalisation', () => {
    it('never reads a shopper’s history unless the storefront says they consented', async () => {
      const { service, listBrowse } = make({ views: VIEWS });
      const page = await service.getPage({ personal: false, guestId: 'guest-1', userId: 'user-1' }, NOW);
      expect(listBrowse).not.toHaveBeenCalled();
      expect(page.personalised).toBe(false);
    });

    it('with consent and a history, leans the feed towards what they viewed and says so', async () => {
      const shared = await make().service.getPage({ personal: false }, NOW);
      const { service, listBrowse } = make({ views: VIEWS });
      const personal = await service.getPage({ personal: true, guestId: 'guest-1' }, NOW);
      expect(listBrowse).toHaveBeenCalledWith({ userId: undefined, guestId: 'guest-1', entityType: 'product', limit: 40 });
      expect(personal.personalised).toBe(true);
      const liked = (page: { items: Array<{ id: string }> }) => ids(page).filter((id) => ['cat0', 'cat1'].includes(`cat${Number(id.slice(1)) % 6}`)).length;
      expect(liked(personal)).toBeGreaterThan(liked(shared));
    });

    it('with consent but no history, is the shared feed and does not claim to be personal', async () => {
      const shared = await make().service.getPage({ personal: false }, NOW);
      const page = await make({ views: ['p000'] }).service.getPage({ personal: true, guestId: 'guest-1' }, NOW);
      expect(page.personalised).toBe(false);
      expect(ids(page)).toEqual(ids(shared));
    });

    it('with consent but nobody to personalise for, is the shared feed', async () => {
      const { service, listBrowse } = make({ views: VIEWS });
      const page = await service.getPage({ personal: true }, NOW);
      expect(listBrowse).not.toHaveBeenCalled();
      expect(page.personalised).toBe(false);
    });

    it('still serves the feed when the history cannot be read', async () => {
      const shared = await make().service.getPage({ personal: false }, NOW);
      const page = await make({ views: new Error('relation "cx_browsing_history" does not exist') }).service.getPage({ personal: true, guestId: 'g' }, NOW);
      expect(page.personalised).toBe(false);
      expect(ids(page)).toEqual(ids(shared));
    });

    it('prefers the signed-in account’s history to the guest id', async () => {
      const { service, listBrowse } = make({ views: VIEWS });
      await service.getPage({ personal: true, userId: 'user-1', guestId: 'guest-1' }, NOW);
      expect(listBrowse).toHaveBeenCalledWith(expect.objectContaining({ userId: 'user-1', guestId: undefined }));
    });

    it('reads a shopper’s history once in ten minutes, not on every page', async () => {
      const { service, listBrowse } = make({ views: VIEWS });
      const first = await service.getPage({ personal: true, guestId: 'guest-1' }, NOW);
      await service.getPage({ cursor: first.nextCursor!, personal: true, guestId: 'guest-1' }, NOW + 1000);
      expect(listBrowse).toHaveBeenCalledTimes(1);
    });

    it('pages a personal feed without repeating a product', async () => {
      const { service } = make({ views: VIEWS });
      const seen: string[] = [];
      let cursor: string | undefined;
      for (let guard = 0; guard < 20; guard++) {
        const page = await service.getPage({ cursor, personal: true, guestId: 'guest-1' }, NOW);
        seen.push(...ids(page));
        if (!page.nextCursor) break;
        cursor = page.nextCursor;
      }
      expect(seen).toHaveLength(120);
      expect(new Set(seen).size).toBe(120);
    });

    it('never puts a personal page in the shared cache', async () => {
      const { service } = make({ views: VIEWS });
      const personal = await service.getPage({ personal: true, guestId: 'guest-1' }, NOW);
      const shared = await service.getPage({ personal: false }, NOW);
      expect(shared.personalised).toBe(false);
      expect(ids(shared)).not.toEqual(ids(personal));
    });
  });

  it('leaves out a product that was removed after the list was built', async () => {
    const { service, setRows } = make();
    const first = await service.getPage({ personal: false }, NOW);
    setRows(ROWS.filter((r) => r.id !== 'p050'));
    const all: string[] = ids(first);
    let cursor = first.nextCursor;
    while (cursor) {
      const page = await service.getPage({ cursor, personal: false }, NOW);
      all.push(...ids(page));
      cursor = page.nextCursor;
    }
    expect(all).not.toContain('p050');
    expect(new Set(all).size).toBe(all.length);
  });
});
