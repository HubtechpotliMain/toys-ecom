import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PDPView } from '@repo/types';
import { ApiClientError } from '../api-client';
import { isDefinitiveApiMiss } from '../seo/api-miss';
import { productJsonLd, websiteJsonLd } from '../json-ld';
import { buildRelatedLinks } from '../product-view/related-links';
import { renderIndex } from '../seo/sitemap';

// Loose access into JSON-LD objects whose shape varies by product.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Loose = Record<string, any>;

describe('isDefinitiveApiMiss', () => {
  afterEach(() => vi.unstubAllEnvs());

  it('treats a 404 as a real miss', () => {
    expect(isDefinitiveApiMiss(new ApiClientError('nope', 404))).toBe(true);
    expect(isDefinitiveApiMiss(new ApiClientError('bad slug', 400))).toBe(true);
  });

  it('never treats a transient failure as a miss', () => {
    expect(isDefinitiveApiMiss(new ApiClientError('slow down', 429))).toBe(false);
    expect(isDefinitiveApiMiss(new ApiClientError('timeout', 408))).toBe(false);
    expect(isDefinitiveApiMiss(new ApiClientError('boom', 500))).toBe(false);
    expect(isDefinitiveApiMiss(new ApiClientError('bad gateway', 502))).toBe(false);
    expect(isDefinitiveApiMiss(new TypeError('fetch failed'))).toBe(false);
  });

  it('keeps builds alive when the API is unreachable', () => {
    vi.stubEnv('NEXT_PHASE', 'phase-production-build');
    expect(isDefinitiveApiMiss(new TypeError('fetch failed'))).toBe(true);
  });
});

const base = {
  name: 'Racing Gear Car',
  slug: 'racing-gear-car',
  description: 'A toy car.',
  basePrice: '493.00',
  compareAtPrice: '549.00',
  imageUrl: 'https://cdn.example/a.webp',
};

describe('productJsonLd offer facts', () => {
  it('states the struck-through MRP only when it is higher than the price', () => {
    const offer = productJsonLd(base).offers as Loose;
    expect(offer.price).toBe('493.00');
    expect(offer.priceSpecification).toMatchObject({
      priceType: 'https://schema.org/StrikethroughPrice',
      price: '549.00',
      priceCurrency: 'INR',
    });
    const same = productJsonLd({ ...base, compareAtPrice: '493.00' }).offers as Loose;
    expect(same.priceSpecification).toBeUndefined();
    const none = productJsonLd({ ...base, compareAtPrice: null }).offers as Loose;
    expect(none.priceSpecification).toBeUndefined();
  });

  it('states free delivery only when the product alone reaches the threshold', () => {
    const free = productJsonLd({ ...base, freeShippingThreshold: 300 }).offers as Loose;
    expect(free.shippingDetails.shippingRate).toMatchObject({ value: '0.00', currency: 'INR' });
    expect(free.shippingDetails.shippingDestination.addressCountry).toBe('IN');
    // No delivery time is promised on the page, so none is published.
    expect(free.shippingDetails.deliveryTime).toBeUndefined();

    const below = productJsonLd({ ...base, basePrice: '199.00', freeShippingThreshold: 300 }).offers as Loose;
    expect(below.shippingDetails).toBeUndefined();
    const unknown = productJsonLd(base).offers as Loose;
    expect(unknown.shippingDetails).toBeUndefined();
  });

  it('does not claim free returns', () => {
    const offer = productJsonLd({ ...base, returnPolicyText: '7-Day Return Policy' }).offers as Loose;
    expect(offer.hasMerchantReturnPolicy.merchantReturnDays).toBe(7);
    expect(offer.hasMerchantReturnPolicy.returnFees).toBeUndefined();
  });

  it('never invents ratings, identifiers or a brand', () => {
    const ld = productJsonLd({ ...base, brandName: 'Generic', reviewCount: 0, averageRating: 0 }) as Loose;
    expect(ld.aggregateRating).toBeUndefined();
    expect(ld.review).toBeUndefined();
    expect(ld.gtin).toBeUndefined();
    expect(ld.mpn).toBeUndefined();
    expect(ld.brand).toBeUndefined();
  });
});

describe('websiteJsonLd', () => {
  it('does not point crawlers at the blocked /search route', () => {
    expect(JSON.stringify(websiteJsonLd())).not.toContain('/search');
  });
});

describe('renderIndex', () => {
  it('omits lastmod unless a real value is supplied', () => {
    expect(renderIndex(['pages'])).not.toContain('<lastmod>');
    expect(renderIndex(['pages'], '2026-11-24T00:00:00.000Z')).toContain(
      '<lastmod>2026-11-24T00:00:00.000Z</lastmod>',
    );
  });
});

function pdp(over: Loose = {}): PDPView {
  return {
    slug: 'racing-gear-car',
    general: {
      name: 'Racing Gear Car',
      brand: { id: 'b1', name: 'Centy', slug: 'Centy' },
      category: { id: 'c1', name: 'Musical Toys', slug: 'Musical-Toy' },
      subcategory: { id: 's1', name: 'Interactive Musical Toys', slug: 'interactive-musical-toys' },
    },
    recommendations: {
      related: [
        { slug: 'toy-a', name: 'Toy A' },
        { slug: 'racing-gear-car', name: 'Self' },
        { slug: 'toy-a', name: 'Toy A again' },
        { slug: '', name: 'No slug' },
      ],
      frequentlyBoughtTogether: [{ slug: 'toy-b', name: 'Toy B' }],
      sameBrand: [],
      ageProgression: Array.from({ length: 12 }, (_, i) => ({ slug: `age-${i}`, name: `Age ${i}` })),
    },
    ...over,
  } as unknown as PDPView;
}

describe('buildRelatedLinks', () => {
  it('links the listings the product belongs to, lowercased', () => {
    const { browse } = buildRelatedLinks(pdp());
    expect(browse).toEqual([
      { href: '/categories/musical-toy/interactive-musical-toys', label: 'Interactive Musical Toys' },
      { href: '/categories/musical-toy', label: 'Musical Toys' },
      { href: '/brands/centy', label: 'Centy toys' },
    ]);
  });

  it('skips placeholder brands', () => {
    const view = pdp();
    (view.general as Loose).brand = { id: 'b', name: 'Generic', slug: 'generic' };
    expect(buildRelatedLinks(view).browse.some((l) => l.href.startsWith('/brands/'))).toBe(false);
  });

  it('returns up to eight unique products and never the product itself', () => {
    const { products } = buildRelatedLinks(pdp());
    expect(products).toHaveLength(8);
    expect(products[0]).toEqual({ href: '/products/toy-a', label: 'Toy A' });
    expect(products[1]).toEqual({ href: '/products/toy-b', label: 'Toy B' });
    const hrefs = products.map((p) => p.href);
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(hrefs).not.toContain('/products/racing-gear-car');
  });

  it('returns nothing when the product has no relations', () => {
    const view = pdp({ recommendations: undefined });
    (view.general as Loose).brand = null;
    (view.general as Loose).category = null;
    (view.general as Loose).subcategory = null;
    expect(buildRelatedLinks(view)).toEqual({ browse: [], products: [] });
  });
});

describe('feedPrices', () => {
  it('sends MRP as price and the selling price as sale_price when the MRP is higher', async () => {
    const { feedPrices } = await import('../seo/merchant-feed');
    expect(feedPrices({ sellingPrice: '493.00', mrp: '549.00' })).toEqual({ price: '549.00 INR', salePrice: '493.00 INR' });
    expect(feedPrices({ sellingPrice: '493', mrp: null, compareAtPrice: '549' })).toEqual({
      price: '549.00 INR',
      salePrice: '493.00 INR',
    });
  });

  it('sends only the selling price when there is no genuine higher MRP', async () => {
    const { feedPrices } = await import('../seo/merchant-feed');
    expect(feedPrices({ sellingPrice: '493.00', mrp: '493.00' })).toEqual({ price: '493.00 INR', salePrice: null });
    expect(feedPrices({ sellingPrice: '493.00', mrp: '100.00' })).toEqual({ price: '493.00 INR', salePrice: null });
    expect(feedPrices({ sellingPrice: 250 })).toEqual({ price: '250.00 INR', salePrice: null });
  });

  it('skips a product with no usable price', async () => {
    const { feedPrices } = await import('../seo/merchant-feed');
    expect(feedPrices(null)).toBeNull();
    expect(feedPrices({ sellingPrice: null })).toBeNull();
    expect(feedPrices({ sellingPrice: '0' })).toBeNull();
    expect(feedPrices({ sellingPrice: 'abc' })).toBeNull();
  });
});
