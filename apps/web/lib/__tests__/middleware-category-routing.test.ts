import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '../../middleware';

const BASE = 'https://www.khilonajunction.com';

function run(path: string, init?: { headers?: Record<string, string> }) {
  return middleware(new NextRequest(`${BASE}${path}`, init));
}

const rewriteOf = (res: Response) => res.headers.get('x-middleware-rewrite');

/**
 * `/categories/{slug}` is the cached ISR page. Only a request whose query
 * changes what is rendered is rewritten, to the on-demand route. A rewrite of
 * the query-less request to a cached copy (the previous design) left every
 * category page uncacheable, so these tests pin the direction.
 */
describe('category routing', () => {
  it('serves an unfiltered category from the public path, with no rewrite', async () => {
    expect(rewriteOf(await run('/categories/musical-toy'))).toBeNull();
    expect(rewriteOf(await run('/categories/diecast-toys/rally-cars'))).toBeNull();
  });

  it('does not rewrite for campaign click IDs or the router cache-buster', async () => {
    const res = await run('/categories/musical-toy?utm_source=ig&gclid=abc&srsltid=x&_rsc=1a2b');
    expect(rewriteOf(res)).toBeNull();
  });

  it.each(['sort=price-asc', 'page=2', 'brand=funskool', 'minPrice=100', 'inStock=1'])(
    'rewrites ?%s to the on-demand route and keeps the query',
    async (qs) => {
      const res = await run(`/categories/musical-toy?${qs}`);
      expect(rewriteOf(res)).toBe(`${BASE}/category-filtered/musical-toy?${qs}`);
    },
  );

  it('rewrites a filtered subcategory to the on-demand subcategory route', async () => {
    const res = await run('/categories/diecast-toys/rally-cars?page=2');
    expect(rewriteOf(res)).toBe(`${BASE}/category-filtered/diecast-toys/rally-cars?page=2`);
  });

  it('rewrites when a rendering parameter is mixed with tracking parameters', async () => {
    const res = await run('/categories/musical-toy?utm_source=ig&sort=newest');
    expect(rewriteOf(res)).toMatch(/\/category-filtered\/musical-toy\?/);
  });

  it('still 308s the legacy ?subcategory= form before any rewrite', async () => {
    const res = await run('/categories/diecast-toys?subcategory=rally-cars');
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe(`${BASE}/categories/diecast-toys/rally-cars`);
  });

  it('never rewrites other catalogue routes', async () => {
    expect(rewriteOf(await run('/categories'))).toBeNull();
    expect(rewriteOf(await run('/categories?page=2'))).toBeNull();
    expect(rewriteOf(await run('/products/eggy-boy?sort=x'))).toBeNull();
    expect(rewriteOf(await run('/categories/a/b/c?sort=x'))).toBeNull();
  });

  it('answers direct requests to the on-demand route with 404', async () => {
    expect((await run('/category-filtered/musical-toy')).status).toBe(404);
    expect((await run('/category-filtered/musical-toy?sort=newest')).status).toBe(404);
    expect((await run('/category-filtered')).status).toBe(404);
  });

  it('still sets the guest id cookie on both paths', async () => {
    expect((await run('/categories/musical-toy')).headers.get('set-cookie') ?? '').toMatch(/guest_id=guest_/);
    expect((await run('/categories/musical-toy?page=2')).headers.get('set-cookie') ?? '').toMatch(/guest_id=guest_/);
  });
});
