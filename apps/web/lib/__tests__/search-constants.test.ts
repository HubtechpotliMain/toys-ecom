import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_POPULAR_BRANDS,
  DEFAULT_TRENDING_SEARCHES,
  SEARCH_COLLECTIONS,
  SEARCH_INPUT_PLACEHOLDER,
  SEARCH_PASSIONS,
  SEARCH_PLATFORMS,
} from '../search/search-constants';

/**
 * The search box's built-in shortcuts are checked against the same public
 * catalogue snapshot the search evaluation uses (768 products, taken from the
 * public API). A shortcut to a brand or category the shop does not have is a
 * dead end on the first tap.
 */
interface Snapshot {
  categories: Array<{ slug: string }>;
  products: Array<{ name: string; brandSlug: string | null; categorySlug: string | null }>;
}
const snapshot = JSON.parse(
  gunzipSync(readFileSync(resolve(__dirname, '../../../api/test/search/catalogue-snapshot.json.gz'))).toString('utf8'),
) as Snapshot;

const productsOfBrand = (slug: string) => snapshot.products.filter((p) => p.brandSlug === slug).length;
const productsInCategory = (slug: string) => snapshot.products.filter((p) => p.categorySlug === slug).length;
const allLinks = [...SEARCH_PASSIONS, ...DEFAULT_POPULAR_BRANDS, ...SEARCH_COLLECTIONS, ...SEARCH_PLATFORMS];

describe('search shortcuts lead somewhere real', () => {
  it('every brand shortcut is a brand with products', () => {
    const brands = allLinks.filter((l) => /^\/brands\/[^/]+$/.test(l.href));
    expect(brands.length).toBeGreaterThan(0);
    for (const b of brands) expect(productsOfBrand(b.href.split('/').pop()!), b.href).toBeGreaterThanOrEqual(5);
  });

  it('every category shortcut is a category with products', () => {
    const cats = allLinks.filter((l) => /^\/categories\/[^/]+$/.test(l.href));
    expect(cats.length).toBeGreaterThan(0);
    for (const c of cats) {
      const slug = c.href.split('/').pop()!;
      expect(snapshot.categories.some((x) => x.slug === slug), c.href).toBe(true);
      expect(productsInCategory(slug), c.href).toBeGreaterThanOrEqual(10);
    }
  });

  it('every default trending search is made of words product names use together', () => {
    for (const term of DEFAULT_TRENDING_SEARCHES) {
      const words = term.toLowerCase().split(' ');
      const hits = snapshot.products.filter((p) => {
        const name = p.name.toLowerCase();
        // "blocks" also counts for "block": a plain plural.
        return words.every((w) => name.includes(w.replace(/s$/, '')));
      }).length;
      expect(hits, term).toBeGreaterThanOrEqual(5);
    }
  });

  it('names no brand the shop does not stock, anywhere a shopper reads it', () => {
    const shown = [SEARCH_INPUT_PLACEHOLDER, ...DEFAULT_TRENDING_SEARCHES, ...allLinks.map((l) => l.label)].join(' | ').toLowerCase();
    for (const brand of ['lego', 'hot wheels', 'barbie', 'funko', 'hasbro', 'mattel', 'funskool', 'nerf']) {
      expect(shown, brand).not.toContain(brand);
    }
  });

  it('links to none of the pages that were found dead', () => {
    const dead = [
      '/explore/interest/stem-learning',
      '/explore/interest/cars-vehicles',
      '/explore/interest/collectibles',
      '/collections/gift-ideas',
      '/brands/lego',
      '/brands/hot-wheels',
      '/brands/hasbro',
      '/brands/mattel',
      '/brands/funskool',
    ];
    for (const l of allLinks) expect(dead, l.label).not.toContain(l.href);
  });
});
