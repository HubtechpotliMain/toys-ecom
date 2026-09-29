import { describe, expect, it } from 'vitest';
import {
  ShipmentPackageDataMissingException,
  resolveShipmentPackage,
  validateMeasuredPackage,
} from '../src/modules/shipping/shipment-package';

const variant = (id: string, over: Partial<Record<string, unknown>> = {}) => ({
  variant: {
    id,
    weightGrams: 400,
    lengthCm: '20',
    widthCm: '15',
    heightCm: '10',
    ...over,
  } as never,
});

const ITEMS = [{ variantId: 'v1', quantity: 1, variantSku: 'SKU-1' }];

describe('resolveShipmentPackage precedence', () => {
  it('uses the measured packing job above everything else', () => {
    const r = resolveShipmentPackage({
      items: ITEMS,
      variants: [variant('v1')],
      packing: { packageWeightKg: '1.45', lengthCm: '30', breadthCm: '20', heightCm: '15' },
      override: { packageWeightKg: '9', lengthCm: '99', breadthCm: '99', heightCm: '99' },
    });
    expect(r.ready).toBe(true);
    expect(r.package).toEqual({
      weightGrams: 1450,
      lengthCm: 30,
      widthCm: 20,
      heightCm: 15,
      source: 'MEASURED_PACKING',
    });
  });

  it('uses the order override when there is no measured package', () => {
    const r = resolveShipmentPackage({
      items: ITEMS,
      variants: [variant('v1')],
      packing: null,
      override: { packageWeightKg: '2', lengthCm: '25', breadthCm: '18', heightCm: '12' },
    });
    expect(r.package?.source).toBe('ORDER_OVERRIDE');
    expect(r.package?.weightGrams).toBe(2000);
  });

  it('falls back to variant defaults when nothing was measured', () => {
    const r = resolveShipmentPackage({ items: ITEMS, variants: [variant('v1')] });
    expect(r.ready).toBe(true);
    expect(r.package?.source).toBe('VARIANT_DEFAULT');
    expect(r.package?.weightGrams).toBe(400);
  });

  it('blocks when neither a measurement nor variant data exists', () => {
    const r = resolveShipmentPackage({
      items: ITEMS,
      variants: [variant('v1', { weightGrams: null, lengthCm: null, widthCm: null, heightCm: null })],
    });
    expect(r.ready).toBe(false);
    expect(r.package).toBeNull();
    expect(r.missing).toEqual({ weight: true, length: true, width: true, height: true });
    expect(r.variantsMissingWeight).toEqual(['SKU-1']);
    expect(r.variantsMissingDimensions).toEqual(['SKU-1']);
  });

  it('never mixes a measured weight with estimated dimensions', () => {
    // Weight was measured but the tape measure was not used. The partial
    // candidate is discarded whole; we do not build a carton out of one
    // measured field and three guessed ones.
    const r = resolveShipmentPackage({
      items: ITEMS,
      variants: [variant('v1')],
      packing: { packageWeightKg: '1.45' },
    });
    expect(r.package?.source).toBe('VARIANT_DEFAULT');
    expect(r.package?.weightGrams).toBe(400);
  });

  it('reports the exact missing fields when only weight is unknown', () => {
    const r = resolveShipmentPackage({
      items: ITEMS,
      variants: [variant('v1', { weightGrams: null })],
    });
    expect(r.ready).toBe(false);
    expect(r.missing).toEqual({ weight: true, length: false, width: false, height: false });
  });

  it('treats zero and negative stored values as missing, not as valid', () => {
    const r = resolveShipmentPackage({
      items: ITEMS,
      variants: [variant('v1', { weightGrams: 0, lengthCm: '0', widthCm: '-5', heightCm: '' })],
    });
    expect(r.ready).toBe(false);
    expect(r.missing.weight).toBe(true);
  });

  it('sums weight across a multi-product order rather than using the first item', () => {
    const r = resolveShipmentPackage({
      items: [
        { variantId: 'a', quantity: 2, variantSku: 'A' },
        { variantId: 'b', quantity: 1, variantSku: 'B' },
        { variantId: 'c', quantity: 3, variantSku: 'C' },
      ],
      variants: [
        variant('a', { weightGrams: 100 }),
        variant('b', { weightGrams: 250 }),
        variant('c', { weightGrams: 50 }),
      ],
    });
    // 100*2 + 250*1 + 50*3 = 600
    expect(r.package?.weightGrams).toBe(600);
  });

  it('exposes the variant-only estimate even when a measurement wins', () => {
    const r = resolveShipmentPackage({
      items: ITEMS,
      variants: [variant('v1')],
      packing: { packageWeightKg: '1.45', lengthCm: '30', breadthCm: '20', heightCm: '15' },
    });
    expect(r.estimatedFromVariants.weightGrams).toBe(400);
  });
});

describe('ShipmentPackageDataMissingException', () => {
  it('carries a machine-readable code and field map, not just a sentence', () => {
    const resolution = resolveShipmentPackage({
      items: ITEMS,
      variants: [variant('v1', { weightGrams: null, lengthCm: null, widthCm: null, heightCm: null })],
    });
    const err = new ShipmentPackageDataMissingException(resolution);
    const body = err.getResponse() as Record<string, unknown>;
    expect(body.code).toBe('SHIPMENT_PACKAGE_DATA_MISSING');
    expect(body.missing).toEqual({ weight: true, length: true, width: true, height: true });
    expect(body.missingFields).toEqual(['weight', 'length', 'width', 'height']);
    expect(body.variantsMissingWeight).toEqual(['SKU-1']);
  });
});

describe('validateMeasuredPackage', () => {
  it('accepts a realistic measured parcel', () => {
    expect(validateMeasuredPackage({ weightGrams: 1450, lengthCm: 30, widthCm: 20, heightCm: 15 })).toEqual({
      weightGrams: 1450,
      lengthCm: 30,
      widthCm: 20,
      heightCm: 15,
    });
  });

  it('accepts decimal measurements', () => {
    const out = validateMeasuredPackage({ weightGrams: 1450.5, lengthCm: 30.25, widthCm: 20, heightCm: 15 });
    expect(out.lengthCm).toBe(30.25);
  });

  it.each([
    ['null weight', { weightGrams: null, lengthCm: 30, widthCm: 20, heightCm: 15 }],
    ['undefined weight', { lengthCm: 30, widthCm: 20, heightCm: 15 }],
    ['zero length', { weightGrams: 100, lengthCm: 0, widthCm: 20, heightCm: 15 }],
    ['negative width', { weightGrams: 100, lengthCm: 30, widthCm: -1, heightCm: 15 }],
    ['NaN height', { weightGrams: 100, lengthCm: 30, widthCm: 20, heightCm: Number.NaN }],
    ['non-numeric', { weightGrams: 'heavy', lengthCm: 30, widthCm: 20, heightCm: 15 }],
    ['absurd weight', { weightGrams: 5_000_000, lengthCm: 30, widthCm: 20, heightCm: 15 }],
    ['absurd length', { weightGrams: 100, lengthCm: 5000, widthCm: 20, heightCm: 15 }],
  ])('rejects %s', (_label, input) => {
    expect(() => validateMeasuredPackage(input as never)).toThrow();
  });

  it('names every invalid field at once rather than one at a time', () => {
    try {
      validateMeasuredPackage({ weightGrams: 0, lengthCm: 0, widthCm: 20, heightCm: 15 });
      throw new Error('should have thrown');
    } catch (err) {
      const body = (err as { getResponse(): Record<string, unknown> }).getResponse();
      expect(body.code).toBe('INVALID_PACKAGE_MEASUREMENTS');
      expect(body.errors).toEqual(['Weight must be greater than 0.', 'Length must be greater than 0.']);
    }
  });
});
