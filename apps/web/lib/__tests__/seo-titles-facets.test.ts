import { describe, expect, it } from 'vitest';
import {
  buildMetadata,
  categoryMeta,
  exploreMeta,
  MAX_TITLE_LENGTH,
  normalizeSiteTitle,
  productMeta,
  truncateAtWord,
  withPageSuffix,
} from '../seo-engine';
import { LLMS_TXT, buildLlmsTxt } from '../seo/llms-txt';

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

describe('title length rule (≤ 60, suffix dropped before the name is cut)', () => {
  it('adds the brand suffix only when the whole title fits in 60', () => {
    expect(normalizeSiteTitle('Wooden Train Set for Kids')).toBe('Wooden Train Set for Kids | Khilona Junction');
    // 50 + 19 = 69 → suffix dropped, specific part kept whole.
    expect(normalizeSiteTitle('STEM & Science Toys for Kids – Buy Online in India')).toBe(
      'STEM & Science Toys for Kids – Buy Online in India',
    );
  });

  it('strips a stored suffix that pushes the title past 60 (live explore pages were 69)', () => {
    expect(normalizeSiteTitle('Birthday Gifts for Kids – Toys & Gift Ideas Online | Khilona Junction')).toBe(
      'Birthday Gifts for Kids – Toys & Gift Ideas Online',
    );
    expect(normalizeSiteTitle('Rakhi Toy Sale 2024 | Premium Indian Toys for Kids - Khilona Junction')).toBe(
      'Rakhi Toy Sale 2024 | Premium Indian Toys for Kids',
    );
  });

  it('keeps a title that leads with the brand (homepage)', () => {
    expect(normalizeSiteTitle('Khilona Junction | Premium Toys for Every Age')).toBe(
      'Khilona Junction | Premium Toys for Every Age',
    );
  });

  it('never cuts mid-word and never ends on a connector', () => {
    const long =
      'Remote Control Monster Truck with Rechargeable Battery and Lights for Kids Aged 6 and Up';
    const out = truncateAtWord(long);
    expect(out.length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
    expect(long.startsWith(out)).toBe(true);
    expect(long.charAt(out.length)).toBe(' ');
    expect(out).not.toMatch(/\s(and|for|with|&|–|-)$/i);
    expect(normalizeSiteTitle(long)).toBe(out);
  });

  it('no generated title exceeds 60 characters', () => {
    const titles = [
      titleOf(productMeta({ name: 'x'.repeat(10) + ' ' + 'Musical Baby Walker with Multi-Function Activity Panel', slug: 'w' })),
      titleOf(categoryMeta({ name: 'Remote Control (RC) Toys', slug: 'remote-control-rc', metaTitle: 'Remote Control (RC) Toys Online in India | Khilona Junction', page: 12 })),
      titleOf(exploreMeta({ name: 'STEM & Science', slug: 'stem', type: 'interest' })),
      titleOf(exploreMeta({ name: 'Birthday Gifts', slug: 'birthday-gifts', type: 'occasion' })),
    ];
    for (const t of titles) expect(t.length).toBeLessThanOrEqual(MAX_TITLE_LENGTH);
  });
});

describe('pagination titles', () => {
  it('puts "– Page N" before the brand suffix', () => {
    expect(withPageSuffix('RC Toys | Khilona Junction', 2)).toBe('RC Toys – Page 2 | Khilona Junction');
    expect(withPageSuffix('RC Toys', 3)).toBe('RC Toys – Page 3');
    expect(withPageSuffix('RC Toys | Khilona Junction', 1)).toBe('RC Toys | Khilona Junction');
  });

  it('keeps the page number when a long admin title has to lose its suffix (live page 2 was 68)', () => {
    const meta = categoryMeta({
      name: 'Remote Control (RC) Toys',
      slug: 'remote-control-rc',
      metaTitle: 'Remote Control (RC) Toys Online in India | Khilona Junction',
      page: 2,
    });
    expect(titleOf(meta)).toBe('Remote Control (RC) Toys Online in India – Page 2');
    expect(canonicalOf(meta)).toMatch(/\/categories\/remote-control-rc\?page=2$/);
    expect(robotsOf(meta).index).toBe(true);
  });

  it('subcategory page N titles fit', () => {
    const meta = categoryMeta({
      name: 'Diecast Toys',
      slug: 'diecast',
      productCount: 40,
      page: 2,
      subcategory: { name: 'Race Cars', slug: 'race-cars' },
    });
    expect(titleOf(meta)).toBe('Race Cars – Diecast Toys – Page 2 | Khilona Junction');
  });
});

describe('facet (filter/sort/price) views', () => {
  it('a filtered category view is noindex,follow and canonical to the clean category', () => {
    const meta = categoryMeta({ name: 'Diecast Toys', slug: 'diecast', productCount: 60, hasFacetFilter: true });
    expect(robotsOf(meta)).toEqual({ index: false, follow: true });
    expect(canonicalOf(meta)).toMatch(/\/categories\/diecast$/);
  });

  it('the clean category stays indexable', () => {
    const meta = categoryMeta({ name: 'Diecast Toys', slug: 'diecast', productCount: 60 });
    expect(robotsOf(meta).index).toBe(true);
  });

  it('a filtered subcategory view is noindex,follow', () => {
    const meta = categoryMeta({
      name: 'Diecast Toys',
      slug: 'diecast',
      productCount: 30,
      hasFacetFilter: true,
      subcategory: { name: 'Race Cars', slug: 'race-cars' },
    });
    expect(robotsOf(meta)).toEqual({ index: false, follow: true });
  });

  it('facetView works on any page type, including the /products page', () => {
    const meta = buildMetadata({ pageType: 'page', title: 'All Toys', canonicalPath: '/products', facetView: true });
    expect(robotsOf(meta)).toEqual({ index: false, follow: true });
  });
});

describe('llms.txt', () => {
  it('lists categories, age pages and policies on the given host, with no broken budget bands', () => {
    const txt = buildLlmsTxt('https://www.khilonajunction.com');
    expect(txt.startsWith('# Khilona Junction\n')).toBe(true);
    expect(txt).toContain('(https://www.khilonajunction.com/categories/remote-control-rc)');
    expect(txt).toContain('(https://www.khilonajunction.com/explore/age/3-5-years)');
    expect(txt).toContain('(https://www.khilonajunction.com/policies/refund-policy)');
    expect(txt).not.toContain('1000-1999');
    expect(txt).not.toContain('2000-above');
  });

  it('serves the owner-approved text verbatim (27 Nov 2026)', () => {
    expect(LLMS_TXT).toContain('run by Matosia Infotech from New Delhi');
    expect(LLMS_TXT).toContain(
      '- [Track Order](https://www.khilonajunction.com/track-order): Check order status with the order number and phone or email',
    );
    expect(LLMS_TXT.endsWith('/become-seller)\n')).toBe(true);
    expect(LLMS_TXT.split('\n')).toHaveLength(125);
    expect(buildLlmsTxt('https://example.test')).toBe(LLMS_TXT);
  });
});
