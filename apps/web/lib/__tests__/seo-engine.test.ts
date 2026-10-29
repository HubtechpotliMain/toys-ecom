import { describe, expect, it } from 'vitest';
import {
  brandMeta,
  categoryMeta,
  clampDescription,
  exploreMeta,
  exploreTitle,
  fallbackMeta,
  formatAgeRangeMonths,
  isPlaceholderSeoTitle,
  isThinListing,
  MIN_INDEXABLE_PRODUCTS,
  productMeta,
  searchMeta,
  toyPhrase,
  utilityMeta,
} from '../seo-engine';

function titleOf(meta: { title?: unknown }): string {
  const t = meta.title as { absolute?: string } | string | undefined;
  return typeof t === 'string' ? t : (t?.absolute ?? '');
}

function robotsOf(meta: { robots?: unknown }): { index?: boolean; follow?: boolean } {
  return (meta.robots ?? {}) as { index?: boolean; follow?: boolean };
}

function canonicalOf(meta: { alternates?: unknown }): string | undefined {
  return (meta.alternates as { canonical?: string } | undefined)?.canonical;
}

describe('toyPhrase', () => {
  it('does not double the head term', () => {
    expect(toyPhrase('Soft Toys')).toBe('Soft Toys');
    expect(toyPhrase('Puzzles & Games')).toBe('Puzzles & Games');
    expect(toyPhrase('Diecast Toys')).toBe('Diecast Toys');
  });
  it('attaches "Toys" to names that lack one and trims stray whitespace', () => {
    expect(toyPhrase('Arts & Crafts  ')).toBe('Arts & Crafts');
    expect(toyPhrase('Musical Toy')).toBe('Musical Toy');
    expect(toyPhrase('Educational & Learning ')).toBe('Educational & Learning Toys');
    expect(toyPhrase('')).toBe('Toys');
  });
});

describe('formatAgeRangeMonths', () => {
  it('converts stored months to a human range', () => {
    expect(formatAgeRangeMonths(36, 60)).toBe('3–5 years');
    expect(formatAgeRangeMonths(0, 12)).toBe('0–12 months');
    expect(formatAgeRangeMonths(6, 36)).toBe('6 months to 3 years');
    expect(formatAgeRangeMonths(96, null)).toBe('8 years and up');
    expect(formatAgeRangeMonths(null, null)).toBe('');
  });
});

describe('clampDescription', () => {
  it('cuts at a word boundary, never mid-word, and strips tags', () => {
    const long = `<p>${'word '.repeat(60)}</p>`;
    const out = clampDescription(long, 100);
    expect(out.length).toBeLessThanOrEqual(100);
    expect(out.endsWith('…')).toBe(true);
    expect(out).not.toContain('<');
  });
});

describe('indexation policy', () => {
  it('never lets a product be noindexed, whatever the PIM stores', () => {
    const meta = productMeta({ name: 'Wooden Train', slug: 'wooden-train', robots: 'noindex,nofollow' });
    expect(robotsOf(meta).index).toBe(true);
  });

  it('always noindexes search and utility pages', () => {
    expect(robotsOf(searchMeta('car')).index).toBe(false);
    expect(robotsOf(searchMeta('car')).follow).toBe(true);
    expect(robotsOf(utilityMeta('Wishlist')).index).toBe(false);
    expect(robotsOf(fallbackMeta('Product Not Found')).index).toBe(false);
  });

  it('gates thin brand, explore, collection and subcategory pages', () => {
    expect(isThinListing(0)).toBe(true);
    expect(isThinListing(MIN_INDEXABLE_PRODUCTS)).toBe(false);

    const emptyBrand = brandMeta({ name: 'Lego', slug: 'lego', productCount: 0 });
    expect(robotsOf(emptyBrand).index).toBe(false);
    expect(robotsOf(emptyBrand).follow).toBe(true);

    const stockedBrand = brandMeta({ name: 'Lego', slug: 'lego', productCount: 16 });
    expect(robotsOf(stockedBrand).index).toBe(true);

    const emptySub = categoryMeta({
      name: 'Diecast Toys',
      slug: 'diecast',
      productCount: 0,
      subcategory: { name: 'Race Cars', slug: 'race-cars' },
    });
    expect(robotsOf(emptySub).index).toBe(false);

    const emptyCategory = categoryMeta({ name: 'Collectible Toys', slug: 'collectibles', productCount: 0 });
    expect(robotsOf(emptyCategory).index).toBe(true);
  });
});

describe('categoryMeta', () => {
  it('builds intent-led titles without the "Toys Toys" double-up', () => {
    const meta = categoryMeta({ name: 'Plush / Soft Toys', slug: 'plush-soft-toys', productCount: 21 });
    expect(titleOf(meta)).toBe('Buy Plush / Soft Toys Online in India | Khilona Junction');
    expect(meta.description).toContain('21 products');
  });

  it('drops the brand suffix instead of exceeding the title length budget', () => {
    const long = productMeta({
      name: 'Hatake Kakashi',
      slug: 'kakashi',
      metaTitle: 'Hatake Kakashi Naruto Action Figure - Anime Desk Collectible',
    });
    expect(titleOf(long)).toBe('Hatake Kakashi Naruto Action Figure - Anime Desk Collectible');

    const short = productMeta({ name: 'Wooden Train', slug: 'wooden-train', metaTitle: 'Wooden Train Set for Kids' });
    expect(titleOf(short)).toBe('Wooden Train Set for Kids | Khilona Junction');
  });

  it('gives subcategories a path canonical, their own title and a description', () => {
    const meta = categoryMeta({
      name: 'Diecast Toys',
      slug: 'diecast',
      productCount: 12,
      subcategory: { name: 'Race Cars', slug: 'race-cars', description: 'Scale race cars from 1:24 to 1:64.' },
    });
    expect(canonicalOf(meta)).toMatch(/\/categories\/diecast\/race-cars$/);
    expect(titleOf(meta)).toBe('Race Cars – Buy Online | Diecast Toys | Khilona Junction');
    expect(meta.description).toBe('Scale race cars from 1:24 to 1:64.');
  });

  it('canonicalises filtered views to the base listing, but keeps deep unfiltered pages', () => {
    const filtered = categoryMeta({ name: 'Diecast Toys', slug: 'diecast', page: 3, hasFacetFilter: true });
    expect(canonicalOf(filtered)).toMatch(/\/categories\/diecast$/);
    const deep = categoryMeta({ name: 'Diecast Toys', slug: 'diecast', page: 3 });
    expect(canonicalOf(deep)).toMatch(/\/categories\/diecast\?page=3$/);
    expect(titleOf(deep)).toContain('Page 3');
  });

  it('respects an admin meta title and only appends the page suffix', () => {
    const meta = categoryMeta({ name: 'STEM Toys', slug: 'stem-toys', metaTitle: 'STEM Toys for Kids', page: 2 });
    expect(titleOf(meta)).toBe('STEM Toys for Kids – Page 2 | Khilona Junction');
  });
});

describe('productMeta', () => {
  it('interpolates ages in years and omits clauses it has no data for', () => {
    const meta = productMeta({ name: 'Wooden Train', slug: 'wooden-train', basePrice: '1299', ageMin: 36, ageMax: 60 });
    expect(meta.description).toContain('₹1,299');
    expect(meta.description).toContain('suitable for 3–5 years');
    expect(meta.description).not.toContain('36');

    const bare = productMeta({ name: 'Wooden Train', slug: 'wooden-train', basePrice: '499' });
    expect(bare.description).not.toContain('suitable for');
    expect(bare.description).not.toContain(' from ');
  });

  it('rejects canonical overrides on placeholder or foreign hosts', () => {
    const meta = productMeta({ name: 'X', slug: 'x', canonicalUrl: 'https://www.example.in/products/x' });
    expect(canonicalOf(meta)).toMatch(/\/products\/x$/);
    expect(canonicalOf(meta)).not.toContain('example');
  });
});

describe('exploreMeta', () => {
  it('treats the seeded "{name} | Khilona Junction" title as unset', () => {
    expect(isPlaceholderSeoTitle('3–5 Years | Khilona Junction', '3–5 Years')).toBe(true);
    expect(isPlaceholderSeoTitle('Best Toys for 3 to 5 Year Olds', '3–5 Years')).toBe(false);
  });

  it('uses intent-matched templates per dimension type', () => {
    expect(exploreTitle('age', '3–5 Years')).toBe('Toys for 3–5 Years – Buy Online in India');
    expect(exploreTitle('budget', 'Under ₹299')).toBe('Toys Under ₹299 – Best Kids Toys Under ₹299');
    expect(exploreTitle('occasion', 'Birthday Gifts')).toBe('Birthday Gifts for Kids – Toys & Gift Ideas Online');
    expect(exploreTitle('interest', 'Building Blocks')).toBe('Building Blocks for Kids – Buy Online in India');

    const meta = exploreMeta({ name: 'Under ₹299', slug: 'under-299', type: 'budget', title: 'Under ₹299 | Khilona Junction', productCount: 47 });
    expect(titleOf(meta)).toBe('Toys Under ₹299 – Best Kids Toys Under ₹299 | Khilona Junction');
    expect(robotsOf(meta).index).toBe(true);

    const empty = exploreMeta({ name: 'STEM & Science', slug: 'stem', type: 'interest', productCount: 0 });
    expect(robotsOf(empty).index).toBe(false);
  });
});
