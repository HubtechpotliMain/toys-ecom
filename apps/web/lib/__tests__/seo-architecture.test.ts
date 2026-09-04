import { describe, expect, it } from 'vitest';
import { canonicalPath, dedupe, escapeXml, productChunkCount, renderIndex, renderUrlset } from '../seo/sitemap';
import { describeImageFilename, productImageAlt } from '../product-view/adapters';
import { sanitizeCmsHtml } from '../sanitize-cms';
import { breadcrumbJsonLd, parseReturnDays, plainText, productJsonLd } from '../json-ld';
import { legacySubcategoryTarget } from '@/components/category/CategoryPageView';

describe('sitemap builder', () => {
  it('normalises paths to lowercase without trailing slashes', () => {
    expect(canonicalPath('/categories/Festival-toys/')).toBe('/categories/festival-toys');
    expect(canonicalPath('//products//X')).toBe('/products/x');
    expect(canonicalPath('/')).toBe('/');
  });

  it('chunks products into files of 1,000', () => {
    expect(productChunkCount(0)).toBe(1);
    expect(productChunkCount(145)).toBe(1);
    expect(productChunkCount(1000)).toBe(1);
    expect(productChunkCount(1001)).toBe(2);
    expect(productChunkCount(12500)).toBe(13);
  });

  it('renders a valid urlset with image extension and de-duplicated locs', () => {
    const xml = renderUrlset(
      dedupe([
        { loc: 'https://www.khilonajunction.com/products/a', lastmod: '2026-09-01T00:00:00.000Z', priority: 0.8, images: [{ loc: 'https://cdn/a.webp', title: 'A & B' }] },
        { loc: 'https://www.khilonajunction.com/products/a' },
      ]),
    );
    expect(xml).toContain('xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"');
    expect(xml.match(/<url>/g)).toHaveLength(1);
    expect(xml).toContain('<image:title>A &amp; B</image:title>');
    expect(xml).toContain('<priority>0.8</priority>');
  });

  it('renders a sitemap index pointing at the child sitemaps', () => {
    const xml = renderIndex(['pages', 'products-0'], '2026-09-04T00:00:00.000Z');
    expect(xml).toContain('<sitemapindex');
    expect(xml).toContain('/sitemaps/pages.xml</loc>');
    expect(xml).toContain('/sitemaps/products-0.xml</loc>');
  });

  it('escapes XML special characters', () => {
    expect(escapeXml(`a<b>&"c'`)).toBe('a&lt;b&gt;&amp;&quot;c&apos;');
  });
});

describe('product image alt text', () => {
  it('derives a hint from descriptive upload filenames only', () => {
    expect(describeImageFilename('https://cdn/uploads/1788439744714-wooden_jigsaw_puzzle.webp')).toBe('wooden jigsaw puzzle');
    expect(describeImageFilename('https://cdn/uploads/1788439744714-img_20260901.webp')).toBe('');
    expect(describeImageFilename('https://cdn/uploads/9f1c2b.webp')).toBe('');
  });

  it('prefers the merchandiser alt, then name, then name + hint, then a view index', () => {
    expect(productImageAlt('Kids Puzzle Toy Set', 2, 'https://cdn/x.webp', 'Child assembling the dog puzzle')).toBe('Child assembling the dog puzzle');
    expect(productImageAlt('Kids Puzzle Toy Set', 0, 'https://cdn/1-wooden_jigsaw_puzzle.webp', null)).toBe('Kids Puzzle Toy Set');
    expect(productImageAlt('Kids Puzzle Toy Set', 1, 'https://cdn/1788439744714-wooden_jigsaw_puzzle.webp', null)).toBe('Kids Puzzle Toy Set – wooden jigsaw puzzle');
    expect(productImageAlt('Kids Puzzle Toy Set', 3, 'https://cdn/9f1c2b.webp', '')).toBe('Kids Puzzle Toy Set – view 4');
  });
});

describe('CMS body sanitiser', () => {
  it('demotes author-pasted H1s so the page keeps a single H1', () => {
    const out = sanitizeCmsHtml('<h1 class="x">Privacy Policy</h1><p>Body</p><h2>Section</h2>');
    expect(out).not.toContain('<h1');
    expect(out).toContain('<h2');
    expect(out).toContain('Privacy Policy');
  });
});

describe('JSON-LD builders', () => {
  it('strips HTML for description fields', () => {
    expect(plainText('<p>Hello&nbsp;<b>world</b></p>')).toBe('Hello world');
  });

  it('reads a return window out of policy text and only then emits a return policy', () => {
    expect(parseReturnDays('7-Day Return Policy: Returns are accepted within 7 days')).toBe(7);
    expect(parseReturnDays('No returns')).toBeNull();

    const withPolicy = productJsonLd({
      name: 'X', slug: 'x', description: null, basePrice: '499', compareAtPrice: null, imageUrl: null,
      returnPolicyText: '7-Day Return Policy',
    }) as { offers: Record<string, unknown> };
    expect((withPolicy.offers.hasMerchantReturnPolicy as { merchantReturnDays: number }).merchantReturnDays).toBe(7);

    const without = productJsonLd({ name: 'X', slug: 'x', description: null, basePrice: '499', compareAtPrice: null, imageUrl: null }) as { offers: Record<string, unknown> };
    expect(without.offers.hasMerchantReturnPolicy).toBeUndefined();
  });

  it('never fabricates ratings, identifiers or audience', () => {
    const ld = productJsonLd({ name: 'X', slug: 'x', description: null, basePrice: '499', compareAtPrice: null, imageUrl: null, reviewCount: 0, averageRating: 0 });
    expect(ld.aggregateRating).toBeUndefined();
    expect(ld.review).toBeUndefined();
    expect(ld.gtin).toBeUndefined();
    expect(ld.audience).toBeUndefined();
    expect((ld.offers as { price: string }).price).toBe('499.00');
  });

  it('maps stored months to years in the audience block', () => {
    const ld = productJsonLd({ name: 'X', slug: 'x', description: null, basePrice: '499', compareAtPrice: null, imageUrl: null, ageMinMonths: 36, ageMaxMonths: 60 }) as { audience: { suggestedMinAge: { value: number }; suggestedMaxAge: { value: number } } };
    expect(ld.audience.suggestedMinAge.value).toBe(3);
    expect(ld.audience.suggestedMaxAge.value).toBe(5);
  });

  it('omits the item URL for the current page when none is given', () => {
    const ld = breadcrumbJsonLd([{ name: 'Home', href: '/' }, { name: 'Current', href: '' }]) as { itemListElement: Array<Record<string, unknown>> };
    expect(ld.itemListElement[1]).not.toHaveProperty('item');
    expect(ld.itemListElement[0]).toHaveProperty('item');
  });
});

describe('legacy ?subcategory= redirect', () => {
  const subs = [{ id: '1', name: 'Race Cars', slug: 'race-cars', imageUrl: null }];

  it('redirects a valid slug to the path form, preserving other params', () => {
    expect(legacySubcategoryTarget('Diecast', { subcategory: 'Race-Cars', sort: 'price_asc', page: '2' }, subs)).toBe(
      '/categories/diecast/race-cars?sort=price_asc&page=2',
    );
  });

  it('does not mint a redirect for an unknown or missing slug', () => {
    expect(legacySubcategoryTarget('diecast', { subcategory: 'nope' }, subs)).toBeNull();
    expect(legacySubcategoryTarget('diecast', {}, subs)).toBeNull();
  });
});
