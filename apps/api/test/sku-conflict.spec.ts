import { describe, expect, it } from 'vitest';
import { isUniqueFieldConflictForVariantUpdate } from '../src/modules/catalog/sku-conflict';

describe('isUniqueFieldConflictForVariantUpdate', () => {
  it('allows the same SKU when it belongs to the variant being updated', () => {
    expect(isUniqueFieldConflictForVariantUpdate('v-1', 'v-1')).toBe(false);
  });

  it('rejects when another variant already owns the SKU', () => {
    expect(isUniqueFieldConflictForVariantUpdate('v-other', 'v-1')).toBe(true);
  });

  it('allows when no existing row is found', () => {
    expect(isUniqueFieldConflictForVariantUpdate(null, 'v-1')).toBe(false);
    expect(isUniqueFieldConflictForVariantUpdate(undefined, 'v-1')).toBe(false);
  });
});
