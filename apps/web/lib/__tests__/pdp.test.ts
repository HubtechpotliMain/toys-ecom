import { describe, it, expect } from 'vitest';
import { productJsonLd, faqJsonLd } from '@/lib/json-ld';
import { getDisplayPrice, formatAgeRange } from '@/components/products/pdp/utils';

describe('productJsonLd', () => {
  it('includes aggregate rating when reviews exist', () => {
    const ld = productJsonLd({
      name: 'Test Toy',
      slug: 'test-toy',
      description: 'A fun toy',
      basePrice: '499',
      compareAtPrice: '599',
      imageUrl: 'https://example.com/img.jpg',
      inStock: true,
      reviewSummary: { averageRating: 4.5, reviewCount: 10 },
      reviews: [{ rating: 5, comment: 'Great!', authorName: 'Parent' }],
    });
    expect(ld['@type']).toBe('Product');
    expect(ld.aggregateRating).toMatchObject({ ratingValue: '4.5', reviewCount: 10 });
    expect(ld.offers).toMatchObject({ availability: 'https://schema.org/InStock' });
  });

  it('marks out of stock availability', () => {
    const ld = productJsonLd({
      name: 'OOS Toy',
      slug: 'oos',
      description: null,
      basePrice: '100',
      compareAtPrice: null,
      imageUrl: null,
      inStock: false,
    });
    expect(ld.offers).toMatchObject({ availability: 'https://schema.org/OutOfStock' });
  });
});

describe('faqJsonLd', () => {
  it('builds FAQPage schema', () => {
    const ld = faqJsonLd([{ question: 'Safe?', answer: 'Yes' }]);
    expect(ld['@type']).toBe('FAQPage');
    expect(ld.mainEntity).toHaveLength(1);
  });
});

describe('pdp utils', () => {
  it('calculates display price from variant', () => {
    const result = getDisplayPrice(
      { pricing: { sellingPrice: '500', compareAtPrice: '600' } } as never,
      { pricing: { sellingPrice: '450', compareAtPrice: '550' } } as never,
    );
    expect(result.price).toBe('450');
    expect(result.discount).toBeGreaterThan(0);
  });

  it('formats age range in years', () => {
    expect(formatAgeRange(36, 96)).toBe('3–8 years');
  });
});

/**
 * Variant MRP on the PDP. Admin writes the canonical MRP to
 * `product_variants.mrp`; this used to read `compareAtPrice` only, so every
 * variant priced through the admin rendered with no struck-through MRP and no
 * discount badge — while the product cards, which already preferred `mrp`,
 * showed both. That disagreement is what made MRP look like it never saved.
 */
describe('getDisplayPrice — per-variant MRP', () => {
  const product = { pricing: { sellingPrice: '1499', mrp: '1999', compareAtPrice: null } } as never;

  it('TEST 8 — shows the selected variant’s own MRP and selling price', () => {
    const a = getDisplayPrice(product, {
      pricing: { sellingPrice: '1499', mrp: '1999', compareAtPrice: null },
    } as never);
    expect(a.price).toBe('1499');
    expect(a.compareAt).toBe('1999');

    const b = getDisplayPrice(product, {
      pricing: { sellingPrice: '1699', mrp: '2199', compareAtPrice: null },
    } as never);
    expect(b.price).toBe('1699');
    expect(b.compareAt).toBe('2199');
    expect(b.savings).toBe(500);
    expect(b.discount).toBeGreaterThan(0);
  });

  it('never shows a product-level MRP beside a variant’s selling price', () => {
    // Variant has no MRP of its own — the pair must stay honest rather than
    // borrowing the product's ₹1,999 to sit beside this variant's ₹2,499.
    const r = getDisplayPrice(product, {
      pricing: { sellingPrice: '2499', mrp: null, compareAtPrice: null },
    } as never);
    expect(r.price).toBe('2499');
    expect(r.compareAt).toBeNull();
    expect(r.savings).toBe(0);
  });

  it('falls back to a variant’s legacy compare-at when it has no mrp column value', () => {
    const r = getDisplayPrice(product, {
      pricing: { sellingPrice: '499', mrp: null, compareAtPrice: '800' },
    } as never);
    expect(r.compareAt).toBe('800');
  });

  it('TEST 9 — products with no variant pricing still use the product-level pair', () => {
    const r = getDisplayPrice(product, null);
    expect(r.price).toBe('1499');
    expect(r.compareAt).toBe('1999');
  });
});
