import { describe, expect, it } from 'vitest';
import { isNull } from 'drizzle-orm';
import { products } from '../src/schema';

describe('soft delete columns', () => {
  it('products table has deletedAt column', () => {
    expect(products.deletedAt).toBeDefined();
    expect(products.deletedAt.name).toBe('deleted_at');
  });

  it('isNull helper works with deletedAt', () => {
    const clause = isNull(products.deletedAt);
    expect(clause).toBeDefined();
  });
});
