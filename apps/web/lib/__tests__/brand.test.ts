import { describe, expect, it } from 'vitest';
import { publishableBrandName } from '../brand';

describe('publishableBrandName', () => {
  it('withholds placeholder brands', () => {
    for (const v of ['Generic', ' generic ', 'UNBRANDED', 'N/A', 'None', '', null, undefined]) {
      expect(publishableBrandName(v as never)).toBeNull();
    }
  });

  it('keeps real brands untouched, including the store brand', () => {
    expect(publishableBrandName('LEGO')).toBe('LEGO');
    expect(publishableBrandName(' Khilona Junction ')).toBe('Khilona Junction');
    expect(publishableBrandName('Generic Toys Co')).toBe('Generic Toys Co');
  });
});
