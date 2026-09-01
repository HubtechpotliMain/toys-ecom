import { describe, expect, it } from 'vitest';
import {
  estimatePackage,
  normalizeIndianMobile,
} from '../src/modules/shipping/package-estimator';

const variant = (
  id: string,
  weightGrams: number | null,
  l: string | null,
  w: string | null,
  h: string | null,
) => ({ variant: { id, weightGrams, lengthCm: l, widthCm: w, heightCm: h } });

describe('estimatePackage', () => {
  it('sums weight across quantity', () => {
    const pkg = estimatePackage(
      [{ variantId: 'v1', quantity: 4, variantSku: 'SKU-1' }],
      [variant('v1', 250, '10', '10', '10')],
    );
    expect(pkg.weightKg).toBe(1);
  });

  // The regression this whole change exists for: ten 10x10x10 items used to be
  // declared as a single 10x10x10 carton because each axis was Math.max'd
  // across variants, so the volumetric weight the courier bills on was
  // understated by the item count.
  it('grows the carton with quantity instead of describing only the largest item', () => {
    const pkg = estimatePackage(
      [{ variantId: 'v1', quantity: 10, variantSku: 'SKU-1' }],
      [variant('v1', 100, '10', '10', '10')],
    );
    expect(pkg.length).toBe(10);
    expect(pkg.breadth).toBe(10);
    // 10 units x 1000cm3 = 10000cm3 over a 10x10 footprint => 100cm tall.
    expect(pkg.height).toBe(100);
  });

  it('never returns a carton narrower or shorter than the largest single item', () => {
    const pkg = estimatePackage(
      [
        { variantId: 'big', quantity: 1, variantSku: 'BIG' },
        { variantId: 'small', quantity: 1, variantSku: 'SMALL' },
      ],
      [variant('big', 500, '40', '30', '20'), variant('small', 50, '5', '5', '5')],
    );
    expect(pkg.length).toBe(40);
    expect(pkg.breadth).toBe(30);
    expect(pkg.height).toBeGreaterThanOrEqual(20);
  });

  it('reports missing weight instead of silently flooring it', () => {
    const pkg = estimatePackage(
      [{ variantId: 'v1', quantity: 2, variantSku: 'SKU-NO-WEIGHT' }],
      [variant('v1', null, '10', '10', '10')],
    );
    expect(pkg.weightKg).toBe(0);
    expect(pkg.itemsMissingWeight).toEqual(['SKU-NO-WEIGHT']);
  });

  it('reports missing dimensions instead of defaulting to 10cm', () => {
    const pkg = estimatePackage(
      [{ variantId: 'v1', quantity: 1, variantSku: 'SKU-NO-DIMS' }],
      [variant('v1', 300, null, null, null)],
    );
    expect(pkg.length).toBe(0);
    expect(pkg.breadth).toBe(0);
    expect(pkg.height).toBe(0);
    expect(pkg.itemsMissingDims).toEqual(['SKU-NO-DIMS']);
  });

  it('treats an unknown variant as missing data rather than zero-weight cargo', () => {
    const pkg = estimatePackage([{ variantId: 'ghost', quantity: 1 }], []);
    expect(pkg.itemsMissingWeight).toEqual(['ghost']);
    expect(pkg.itemsMissingDims).toEqual(['ghost']);
    expect(pkg.weightKg).toBe(0);
  });
});

describe('normalizeIndianMobile', () => {
  it('accepts a bare 10-digit mobile', () => {
    expect(normalizeIndianMobile('9876543210')).toBe('9876543210');
  });

  it('strips +91 / 91 / 0 prefixes and separators', () => {
    expect(normalizeIndianMobile('+91 98765-43210')).toBe('9876543210');
    expect(normalizeIndianMobile('919876543210')).toBe('9876543210');
    expect(normalizeIndianMobile('09876543210')).toBe('9876543210');
  });

  it('rejects anything that is not a valid Indian mobile', () => {
    // Shiprocket accepts these silently and the parcel then fails at the
    // delivery attempt as an NDR, days later.
    expect(normalizeIndianMobile('')).toBeNull();
    expect(normalizeIndianMobile(null)).toBeNull();
    expect(normalizeIndianMobile('12345')).toBeNull();
    expect(normalizeIndianMobile('1234567890')).toBeNull(); // must start 6-9
    expect(normalizeIndianMobile('98765432101')).toBeNull(); // too long
  });
});
