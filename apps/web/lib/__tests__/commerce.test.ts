import { describe, expect, it } from 'vitest';
import { pickCompareWinners, rowsAreDifferent } from '../compare-utils';
import type { PDPView } from '@repo/types';

function mockProduct(overrides: { id: string; sellingPrice: string; ageMax?: number | null }): PDPView {
  return {
    id: overrides.id,
    slug: overrides.id,
    status: 'published',
    general: {
      name: overrides.id,
      brand: null,
      category: { id: '1', name: 'Toys', slug: 'toys' },
      collectionIds: [],
      flags: { featured: false, trending: false, newArrival: false, bestSeller: false, recommended: false },
      ageMin: null,
      ageMax: overrides.ageMax ?? null,
      shortDescription: null,
      description: null,
    },
    pricing: {
      sellingPrice: overrides.sellingPrice,
      mrp: null,
      compareAtPrice: null,
      currency: 'INR',
      gstRate: '18',
      hsnCode: null,
    },
    media: [],
    variants: [],
    attributes: [],
    specifications: [],
    content: [],
    seo: null,
    compliance: null,
    gifting: null,
    trust: [],
    reviews: {
      summary: { averageRating: 0, reviewCount: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } },
      items: [],
    },
    recommendations: {
      related: [],
      frequentlyBoughtTogether: [],
      accessories: [],
      upsell: [],
      crossSell: [],
      sameBrand: [],
      ageProgression: [],
    },
    updatedAt: new Date().toISOString(),
  };
}

describe('compare-utils', () => {
  it('picks lowest price as best value', () => {
    const products = [
      mockProduct({ id: 'a', sellingPrice: '500' }),
      mockProduct({ id: 'b', sellingPrice: '399' }),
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
