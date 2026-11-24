import { describe, expect, it } from 'vitest';
import { groupableVariants, productGroupJsonLd, variantUrl, type ProductGroupVariant } from '@/lib/seo/product-group';
import { categoryHasGuides, guidesForCategory } from '@/lib/seo/category-guides';
import { buildPageHref } from '@/lib/plp-pagination';

const base = {
  '@context': 'https://schema.org',
  '@type': 'Product',
  '@id': 'https://www.example.com/products/rc-car#product',
  name: 'RC Car',
  url: 'https://www.example.com/products/rc-car',
  image: ['https://cdn.example.com/a.jpg'],
  sku: 'RC-1',
  gtin: '8901234567890',
  color: 'Red',
  brand: { '@type': 'Brand', name: 'Acme' },
  offers: {
    '@type': 'Offer',
    url: 'https://www.example.com/products/rc-car',
    priceCurrency: 'INR',
    price: '499.00',
    availability: 'https://schema.org/InStock',
    seller: { '@id': 'https://www.example.com/#organization' },
    priceSpecification: { '@type': 'UnitPriceSpecification', price: '599.00' },
    hasMerchantReturnPolicy: { '@type': 'MerchantReturnPolicy', merchantReturnDays: 7 },
  },
};

const variant = (over: Partial<ProductGroupVariant>): ProductGroupVariant => ({
  sku: 'RC-RED',
  status: 'active',
  attributes: { color: 'Red' },
  sellingPrice: '499.00',
  mrp: '599.00',
  inStock: true,
  ...over,
});

describe('productGroupJsonLd', () => {
  it('leaves a single-variant product as a plain Product', () => {
    expect(productGroupJsonLd(base, [variant({})])).toBe(base);
    expect(productGroupJsonLd(base, [variant({ attributes: {} }), variant({ sku: 'B', attributes: {} })])).toBe(base);
  });

  it('keeps plain Product markup when an option axis has no schema.org property', () => {
    const out = productGroupJsonLd(base, [
      variant({ attributes: { edition: 'A' } }),
      variant({ sku: 'RC-B', attributes: { edition: 'B' } }),
    ]);
    expect(out).toBe(base);
  });

  it('describes each variant with its own price, stock, identifier and URL', () => {
    const out = productGroupJsonLd(
      base,
      [
        variant({ barcode: '8901234567890', imageUrl: 'https://cdn.example.com/red.jpg' }),
        variant({ sku: 'RC BLUE', attributes: { color: 'Blue' }, sellingPrice: '549.00', mrp: null, inStock: false }),
      ],
      { freeShippingThreshold: 500 },
    ) as Record<string, unknown>;

    expect(out['@type']).toBe('ProductGroup');
    expect(out.variesBy).toEqual(['https://schema.org/color']);
    // Group-level markup carries shared facts only.
    expect(out).not.toHaveProperty('offers');
    expect(out).not.toHaveProperty('gtin');
    expect(out).not.toHaveProperty('color');
    expect(out.brand).toEqual({ '@type': 'Brand', name: 'Acme' });

    const [red, blue] = out.hasVariant as Array<Record<string, unknown>>;
    const redOffer = red!.offers as Record<string, unknown>;
    const blueOffer = blue!.offers as Record<string, unknown>;

    expect(red!.color).toBe('Red');
    expect(red!.gtin).toBe('8901234567890');
    expect(red!.image).toBe('https://cdn.example.com/red.jpg');
    expect(redOffer.price).toBe('499.00');
    expect(redOffer.priceSpecification).toMatchObject({ price: '599.00' });
    // 499 is under the 500 threshold: free delivery is not claimed.
    expect(redOffer).not.toHaveProperty('shippingDetails');

    expect(blue!.url).toBe('https://www.example.com/products/rc-car?variant=RC%20BLUE');
    // No barcode on this variant: none is invented or inherited.
    expect(blue).not.toHaveProperty('gtin');
    expect(blueOffer.price).toBe('549.00');
    expect(blueOffer.availability).toBe('https://schema.org/OutOfStock');
    // No higher list price recorded for this variant.
    expect(blueOffer).not.toHaveProperty('priceSpecification');
    expect(blueOffer).toHaveProperty('shippingDetails');
    // The return policy is shared, so it carries over.
    expect(blueOffer.hasMerchantReturnPolicy).toMatchObject({ merchantReturnDays: 7 });
  });

  it('ignores inactive, unpriced and duplicate-option variants', () => {
    const group = groupableVariants([
      variant({}),
      variant({ sku: 'DUP', attributes: { color: 'red' } }),
      variant({ sku: 'OFF', attributes: { color: 'Green' }, status: 'inactive' }),
      variant({ sku: 'FREE', attributes: { color: 'Pink' }, sellingPrice: '0' }),
      variant({ sku: 'BLUE', attributes: { color: 'Blue' } }),
    ]);
    expect(group?.variants.map((v) => v.sku)).toEqual(['RC-RED', 'BLUE']);
  });

  it('builds the preselect URL', () => {
    expect(variantUrl('https://x.test/products/a', 'A/1')).toBe('https://x.test/products/a?variant=A%2F1');
  });
});

describe('guidesForCategory', () => {
  const posts = [
    { slug: 'best-remote-control-cars-under-1000-for-kids', title: ' Best RC cars under ₹1000 ' },
    { slug: 'best-rc-animals-2026', title: 'Best RC animals' },
    { slug: 'unrelated', title: 'Unrelated' },
  ];

  it('links only guides the CMS lists as published', () => {
    const guides = guidesForCategory('Remote-Control-RC', posts);
    expect(guides.map((g) => g.href)).toEqual(['/blog/best-remote-control-cars-under-1000-for-kids', '/blog/best-rc-animals-2026']);
    expect(guides[0]!.title).toBe('Best RC cars under ₹1000');
  });

  it('returns nothing for a category with no mapped guides or no published posts', () => {
    expect(guidesForCategory('board-games', posts)).toEqual([]);
    expect(guidesForCategory('remote-control-rc', [])).toEqual([]);
    expect(categoryHasGuides('board-games')).toBe(false);
    expect(categoryHasGuides('musical-toy')).toBe(true);
  });
});

describe('buildPageHref', () => {
  it('links page 1 to the clean path, never a bare "?"', () => {
    expect(buildPageHref({ page: '2' }, 1, '/categories/rc')).toBe('/categories/rc');
    expect(buildPageHref({ page: '2', sort: 'price_asc' }, 1, '/categories/rc')).toBe('/categories/rc?sort=price_asc');
    expect(buildPageHref({}, 3, '/categories/rc')).toBe('/categories/rc?page=3');
  });

  it('stays relative when no path is given', () => {
    expect(buildPageHref({ sort: 'new' }, 2)).toBe('?sort=new&page=2');
  });
});
