import { describe, expect, it } from 'vitest';
import { PROTECTED_PRODUCT_FIELDS, stripProtectedProductFields } from '../src/modules/catalog/product-write.guard';

/**
 * `PATCH admin/products/:id` spreads its body into UPDATE products. Identity,
 * audit, derived-metric and workflow columns must not be settable that way.
 */
describe('stripProtectedProductFields', () => {
  it('keeps ordinary catalogue fields and drops undefined values', () => {
    expect(stripProtectedProductFields({ slug: 'new-slug', name: undefined, basePrice: '10.00' })).toEqual({
      slug: 'new-slug',
      basePrice: '10.00',
    });
  });

  it('removes every protected column, including workflow and analytics fields', () => {
    const attempt: Record<string, unknown> = { slug: 'x' };
    for (const key of PROTECTED_PRODUCT_FIELDS) attempt[key] = 'tampered';
    expect(stripProtectedProductFields(attempt)).toEqual({ slug: 'x' });
  });

  it('protects the columns that matter', () => {
    for (const key of ['id', 'deletedAt', 'viewCount', 'averageRating', 'reviewCount', 'status', 'approvedBy', 'publishedAt']) {
      expect(PROTECTED_PRODUCT_FIELDS.has(key)).toBe(true);
    }
  });

  it('does not mutate the input', () => {
    const input = { slug: 'x', viewCount: 9 };
    stripProtectedProductFields(input);
    expect(input).toEqual({ slug: 'x', viewCount: 9 });
  });
});
