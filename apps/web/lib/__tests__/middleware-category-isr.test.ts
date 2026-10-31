import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '../../middleware';

const BASE = 'https://www.khilonajunction.com';

function run(path: string, init?: { headers?: Record<string, string> }) {
  return middleware(new NextRequest(`${BASE}${path}`, init));
}

const rewriteOf = (res: Response) => res.headers.get('x-middleware-rewrite');

describe('cached category rewrite', () => {
  it('serves an unfiltered category from the cached route', async () => {
    const res = await run('/categories/musical-toy');
    expect(rewriteOf(res)).toBe(`${BASE}/category-isr/musical-toy`);
  });

  it('serves an unfiltered subcategory from the cached route', async () => {
    const res = await run('/categories/diecast-toys/rally-cars');
    expect(rewriteOf(res)).toBe(`${BASE}/category-isr/diecast-toys/rally-cars`);
  });

  it('ignores campaign click IDs and the router cache-buster', async () => {
    const res = await run('/categories/musical-toy?utm_source=ig&gclid=abc&srsltid=x&_rsc=1a2b');
    expect(rewriteOf(res)).toMatch(/\/category-isr\/musical-toy\?/);
  });

  it.each(['sort=price-asc', 'page=2', 'brand=funskool', 'minPrice=100', 'inStock=1'])(
    'leaves ?%s on the dynamic route',
    async (qs) => {
      const res = await run(`/categories/musical-toy?${qs}`);
      expect(rewriteOf(res)).toBeNull();
    },
  );

  it('still 308s the legacy ?subcategory= form before any rewrite', async () => {
    const res = await run('/categories/diecast-toys?subcategory=rally-cars');
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe(`${BASE}/categories/diecast-toys/rally-cars`);
  });

  it('never rewrites other catalogue routes', async () => {
    expect(rewriteOf(await run('/categories'))).toBeNull();
    expect(rewriteOf(await run('/products/eggy-boy'))).toBeNull();
    expect(rewriteOf(await run('/categories/a/b/c'))).toBeNull();
  });

  it('answers direct requests to the cached route with 404', async () => {
    expect((await run('/category-isr/musical-toy')).status).toBe(404);
    expect((await run('/category-isr')).status).toBe(404);
  });

  it('still sets the guest id cookie on a rewritten request', async () => {
    const res = await run('/categories/musical-toy');
    expect(res.headers.get('set-cookie') ?? '').toMatch(/guest_id=guest_/);
  });
});
