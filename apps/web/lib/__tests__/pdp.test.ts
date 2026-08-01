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
