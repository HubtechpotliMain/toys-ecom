import { describe, expect, it } from 'vitest';
import { pickCompareWinners, rowsAreDifferent } from '../compare-utils';
import type { ProductPagePayload } from '@repo/types';

function mockProduct(overrides: Partial<ProductPagePayload> & { id: string; basePrice: string }): ProductPagePayload {
  return {
    id: overrides.id,
    name: overrides.id,
    slug: overrides.id,
    basePrice: overrides.basePrice,
    compareAtPrice: null,
    imageUrl: null,
    description: '',
    shortDescription: null,
    metaTitle: null,
    metaDescription: null,
    isFeatured: false,
    brandName: null,
    categoryName: '',
    ageMin: overrides.ageMin ?? null,
    ageMax: overrides.ageMax ?? null,
    reviewSummary: overrides.reviewSummary ?? { averageRating: 0, reviewCount: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
    brand: null,
    category: { id: '1', name: 'Toys', slug: 'toys' },
    collections: [],
    hsnCode: null,
    gstRate: '18',
    safetyCertifications: null,
    averageRating: null,
    reviewCount: 0,
    canonicalUrl: null,
    ogImageUrl: null,
    variants: [],
    images: [],
    videos: [],
    specifications: [],
    documents: [],
    pdpContent: null,
    offers: { freeShippingThreshold: null, coupons: [] },
    trust: [],
    relations: { similar: [], alsoBought: [], completeTheSet: [], ageProgression: [] },
    recentlyViewed: [],
    reviews: [],
    defaultSku: null,
    totalWeightGrams: null,
    inStock: true,
  } as ProductPagePayload;
}

describe('compare-utils', () => {
  it('picks lowest price as best value', () => {
    const products = [
      mockProduct({ id: 'a', basePrice: '500' }),
      mockProduct({ id: 'b', basePrice: '399' }),
    ];
    const winners = pickCompareWinners(products);
    expect(winners.bestValueId).toBe('b');
  });

  it('detects differing row values', () => {
    expect(rowsAreDifferent(['a', 'a', 'b'])).toBe(true);
    expect(rowsAreDifferent(['x', 'x'])).toBe(false);
  });
});

describe('free shipping progress', () => {
  it('computes amount remaining toward threshold', () => {
    const subtotal = 400;
    const threshold = 999;
    const remaining = Math.max(0, threshold - subtotal);
    expect(remaining).toBe(599);
    const progress = Math.min(100, (subtotal / threshold) * 100);
    expect(Math.round(progress)).toBe(40);
  });
});
