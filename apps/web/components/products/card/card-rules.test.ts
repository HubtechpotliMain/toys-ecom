import { describe, expect, it } from 'vitest';
import { MIN_REVIEWS_FOR_RATING, resolveAgeLabel, resolveBadge, resolveRating, type ProductCardProduct } from './types';

const product = (over: Partial<ProductCardProduct> = {}): ProductCardProduct =>
  ({
    id: 'p1',
    slug: 'p1',
    name: 'Toy',
    brand: null,
    thumbnailUrl: null,
    pricing: { sellingPrice: '100', mrp: '100', compareAtPrice: null, currency: 'INR', discountPercent: 0 },
    inStock: true,
    flags: {},
    averageRating: null,
    reviewCount: 0,
    ...over,
  }) as ProductCardProduct;

describe('what a product card may claim', () => {
  describe('"Bestseller"', () => {
    it('is shown when sales say so', () => {
      expect(resolveBadge(product({ flags: { bestSeller: true } as never }))).toBe('bestseller');
    });

    it('is NOT shown just because a merchandiser featured the product', () => {
      expect(resolveBadge(product({ flags: { featured: true } as never }))).toBeNull();
      // Featured and on sale: the true thing, "sale", is what shows.
      expect(
        resolveBadge(product({ flags: { featured: true } as never, pricing: { sellingPrice: '80', mrp: '100', compareAtPrice: '100', currency: 'INR', discountPercent: 20 } as never })),
      ).toBe('sale');
    });
  });

  describe('stars', () => {
    it('are shown once enough shoppers have reviewed the product', () => {
      expect(resolveRating(product({ averageRating: 4.6, reviewCount: MIN_REVIEWS_FOR_RATING }))).toBe(4.6);
      expect(resolveRating(product({ averageRating: 4.6, reviewCount: 250 }))).toBe(4.6);
    });

    it('are not shown for one or two reviews, or none', () => {
      expect(resolveRating(product({ averageRating: 5, reviewCount: 1 }))).toBeNull();
      expect(resolveRating(product({ averageRating: 5, reviewCount: MIN_REVIEWS_FOR_RATING - 1 }))).toBeNull();
      expect(resolveRating(product({ averageRating: 5, reviewCount: undefined }))).toBeNull();
      expect(resolveRating(product({ averageRating: null, reviewCount: 40 }))).toBeNull();
    });

    it('never go outside 0 to 5, whatever the data says', () => {
      expect(resolveRating(product({ averageRating: 7, reviewCount: 9 }))).toBe(5);
      expect(resolveRating(product({ averageRating: Number.NaN, reviewCount: 9 }))).toBeNull();
    });
  });

  describe('who it is for', () => {
    it('is said from the product’s own age range (months), and left out when there is none', () => {
      expect(resolveAgeLabel(product({ ageMin: 36, ageMax: 60 }))).toBe('Ages 3–5');
      expect(resolveAgeLabel(product({ ageMin: 96, ageMax: null }))).toBe('Ages 8+');
      expect(resolveAgeLabel(product({ ageMin: null, ageMax: null }))).toBeNull();
      expect(resolveAgeLabel(product())).toBeNull();
    });
  });
});
