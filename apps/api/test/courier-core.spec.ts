import { describe, expect, it } from 'vitest';
import {
  assertValidPackages,
  computeChargeable,
  roundToSlab,
  validatePackage,
  type WeightPolicy,
} from '../src/modules/shipping/courier/package-engine';
import { canAdvanceStatus, mapAmazonEvent, mapShiprocketCourierStatus } from '../src/modules/shipping/courier/courier-status';
import {
  applyEligibility,
  computeSavings,
  pickDocumentFormat,
  resolveCodAmount,
  sortRates,
} from '../src/modules/shipping/courier/rate-comparison';
import type { ShippingRate } from '../src/modules/shipping/courier/provider.types';

const policy5000: WeightPolicy = { volumetricDivisor: 5000, slabKg: 0.5, rounding: 'CEIL_TO_SLAB', verified: true, source: 'test' };

const draft = (over: Record<string, unknown> = {}) => ({
  weight: 2,
  weightUnit: 'kg' as const,
  length: 40,
  width: 30,
  height: 20,
  dimensionUnit: 'cm' as const,
  ...over,
});

describe('validatePackage', () => {
  it('normalizes kg/cm to grams/cm', () => {
    const r = validatePackage(draft());
    expect(r.ok).toBe(true);
    expect(r.package).toMatchObject({ weightGrams: 2000, lengthCm: 40, widthCm: 30, heightCm: 20 });
  });

  it('converts grams and inches', () => {
    const r = validatePackage(draft({ weight: 750, weightUnit: 'g', length: 10, width: 8, height: 4, dimensionUnit: 'in' }));
    expect(r.package).toMatchObject({ weightGrams: 750, lengthCm: 25.4, widthCm: 20.32, heightCm: 10.16 });
  });

  it.each([
    ['zero weight', { weight: 0 }, 'weight'],
    ['negative height', { height: -3 }, 'height'],
    ['blank length', { length: '' }, 'length'],
    ['non-numeric width', { width: 'abc' }, 'width'],
    ['over-limit weight', { weight: 60 }, 'weight'],
    ['over-limit edge', { length: 301 }, 'length'],
  ])('rejects %s', (_n, over, field) => {
    const r = validatePackage(draft(over));
    expect(r.ok).toBe(false);
    expect(r.errors[field as 'weight']).toBeTruthy();
  });

  it('flags a weight that looks like grams typed into the kg field, without blocking', () => {
    const r = validatePackage(draft({ weight: 30 }));
    expect(r.ok).toBe(true);
    expect(r.warnings.map((w) => w.code)).toContain('WEIGHT_LOOKS_LIKE_GRAMS');
  });

  it('flags dimensions that look like inches typed as cm', () => {
    const r = validatePackage(draft({ length: 3, width: 2, height: 1 }));
    expect(r.warnings.map((w) => w.code)).toContain('DIMENSIONS_LOOK_LIKE_INCHES');
  });

  it('flags a weight far from the catalogue estimate', () => {
    const r = validatePackage(draft({ weight: 9 }), { catalogueWeightGrams: 800 });
    expect(r.warnings.map((w) => w.code)).toContain('WEIGHT_FAR_FROM_CATALOGUE');
    expect(validatePackage(draft({ weight: 1 }), { catalogueWeightGrams: 800 }).warnings).toHaveLength(0);
  });

  it('warns when the box is far bigger than its weight', () => {
    const r = validatePackage(draft({ weight: 0.3, length: 60, width: 50, height: 40 }));
    expect(r.warnings.map((w) => w.code)).toContain('BOX_MUCH_BIGGER_THAN_WEIGHT');
  });
});

describe('assertValidPackages', () => {
  it('rejects an empty list and an excessive count', () => {
    expect(() => assertValidPackages([])).toThrow();
    expect(() => assertValidPackages(Array.from({ length: 11 }, () => draft()))).toThrow();
  });
  it('labels which package is wrong', () => {
    try {
      assertValidPackages([draft(), draft({ height: 0 })]);
      throw new Error('should not pass');
    } catch (e) {
      expect(JSON.stringify((e as { response: unknown }).response)).toContain('Package 2');
    }
  });
});

describe('computeChargeable', () => {
  it('matches the worked example: 40×30×20 cm, 2 kg, ÷5000 → 4.8 kg volumetric', () => {
    const c = computeChargeable([{ weightGrams: 2000, lengthCm: 40, widthCm: 30, heightCm: 20 }], policy5000);
    expect(c.volumetricKg).toBe(4.8);
    expect(c.basis).toBe('volumetric');
    expect(c.billableKg).toBe(4.8);
    expect(c.chargeableKg).toBe(5);
    expect(c.explanation).toContain('volumetric');
  });

  it('uses the courier-specific divisor, not a universal one', () => {
    const p = [{ weightGrams: 1000, lengthCm: 40, widthCm: 30, heightCm: 20 }];
    const a = computeChargeable(p, { ...policy5000, volumetricDivisor: 4000 });
    expect(a.volumetricKg).toBe(6);
    expect(a.divisor).toBe(4000);
  });

  it('bills actual weight for a dense parcel', () => {
    const c = computeChargeable([{ weightGrams: 3000, lengthCm: 10, widthCm: 10, heightCm: 10 }], policy5000);
    expect(c.basis).toBe('actual');
    expect(c.chargeableKg).toBe(3);
  });

  it('marks unverified policies in the explanation', () => {
    const c = computeChargeable([{ weightGrams: 500, lengthCm: 10, widthCm: 10, heightCm: 10 }], { ...policy5000, verified: false });
    expect(c.verified).toBe(false);
    expect(c.explanation).toContain('our assumption');
  });

  it('sums multiple packages', () => {
    const c = computeChargeable(
      [
        { weightGrams: 1000, lengthCm: 10, widthCm: 10, heightCm: 10 },
        { weightGrams: 1500, lengthCm: 10, widthCm: 10, heightCm: 10 },
      ],
      policy5000,
    );
    expect(c.actualKg).toBe(2.5);
  });
});

describe('roundToSlab', () => {
  it('rounds up and ignores float noise', () => {
    expect(roundToSlab(1.0000000001, 0.5, 'CEIL_TO_SLAB')).toBe(1);
    expect(roundToSlab(1.01, 0.5, 'CEIL_TO_SLAB')).toBe(1.5);
    expect(roundToSlab(0.1, 0.5, 'CEIL_TO_SLAB')).toBe(0.5);
    expect(roundToSlab(1.26, 0.5, 'NEAREST_SLAB')).toBe(1.5);
    expect(roundToSlab(1.234, 0.5, 'NONE')).toBe(1.234);
  });
});

describe('status ordering', () => {
  it('never lets an older event pull the status backwards', () => {
    expect(canAdvanceStatus('IN_TRANSIT', 'PICKED_UP')).toBe(false);
    expect(canAdvanceStatus('PICKED_UP', 'IN_TRANSIT')).toBe(true);
  });
  it('treats delivered / rto-delivered / cancelled as final', () => {
    expect(canAdvanceStatus('DELIVERED', 'IN_TRANSIT')).toBe(false);
    expect(canAdvanceStatus('CANCELLED', 'BOOKED')).toBe(false);
    expect(canAdvanceStatus('RTO_DELIVERED', 'DELIVERED')).toBe(false);
  });
  it('does not return from an RTO leg to forward statuses', () => {
    expect(canAdvanceStatus('RTO_INITIATED', 'OUT_FOR_DELIVERY')).toBe(false);
    expect(canAdvanceStatus('RTO_INITIATED', 'RTO_IN_TRANSIT')).toBe(true);
  });
  it('lets a retry succeed after an NDR', () => {
    expect(canAdvanceStatus('NDR', 'DELIVERED')).toBe(true);
  });
  it('EXCEPTION never overrides', () => {
    expect(canAdvanceStatus('IN_TRANSIT', 'EXCEPTION')).toBe(false);
  });
});

describe('status mapping', () => {
  it('maps documented Amazon event codes and ignores unknown ones', () => {
    expect(mapAmazonEvent('PickupDone')).toBe('PICKED_UP');
    expect(mapAmazonEvent('Delivered', 'FORWARD')).toBe('DELIVERED');
    expect(mapAmazonEvent('Delivered', 'RETURNS')).toBe('RTO_DELIVERED');
    expect(mapAmazonEvent('Undeliverable')).toBe('NDR');
    expect(mapAmazonEvent('ReturnInitiated')).toBe('RTO_INITIATED');
    expect(mapAmazonEvent('SomethingNew')).toBeNull();
  });
  it('maps shiprocket text', () => {
    expect(mapShiprocketCourierStatus('RTO Delivered')).toBe('RTO_DELIVERED');
    expect(mapShiprocketCourierStatus('Delivered')).toBe('DELIVERED');
    expect(mapShiprocketCourierStatus('Out For Delivery')).toBe('OUT_FOR_DELIVERY');
  });
});

const chargeable = computeChargeable([{ weightGrams: 500, lengthCm: 10, widthCm: 10, heightCm: 10 }], policy5000);
const rate = (id: string, total: number, over: Partial<ShippingRate> = {}): ShippingRate => ({
  quoteId: id,
  provider: 'shiprocket',
  providerName: 'Shiprocket',
  courierId: id,
  courierName: id,
  serviceId: null,
  serviceName: null,
  currency: 'INR',
  baseCharge: null,
  fuelSurcharge: null,
  gst: null,
  codCharge: null,
  otherCharges: null,
  rtoCharge: null,
  totalCharge: total,
  totalIncludesGst: null,
  priceKind: 'QUOTED',
  estimatedDeliveryDate: null,
  deliveryDays: 4,
  pickupDate: null,
  serviceable: true,
  pickupAvailable: true,
  codSupported: true,
  prepaidSupported: true,
  expiresAt: null,
  chargeable,
  warnings: [],
  ineligibleReasons: [],
  ...over,
});

describe('rate comparison', () => {
  const now = new Date('2026-10-30T10:00:00Z');

  it('blocks a non-COD service for a COD order and an expired quote', () => {
    const rates = applyEligibility(
      [rate('a', 50, { codSupported: false }), rate('b', 60, { expiresAt: '2026-10-30T09:00:00Z' }), rate('c', 70)],
      { isCod: true, codAmount: 500 },
      now,
    );
    expect(rates[0].ineligibleReasons.join()).toContain('Cash on Delivery');
    expect(rates[1].ineligibleReasons.join()).toContain('expired');
    expect(rates[2].ineligibleReasons).toHaveLength(0);
  });

  it('puts bookable options first and keeps ineligible ones visible', () => {
    const rates = applyEligibility([rate('cheap-bad', 10, { serviceable: false }), rate('ok', 90)], { isCod: false, codAmount: 0 }, now);
    const sorted = sortRates(rates, 'cheapest');
    expect(sorted.map((r) => r.quoteId)).toEqual(['ok', 'cheap-bad']);
  });

  it('sorts fastest by date then price', () => {
    const sorted = sortRates([rate('slow', 40, { deliveryDays: 6 }), rate('fast', 80, { deliveryDays: 2 })], 'fastest');
    expect(sorted[0].quoteId).toBe('fast');
  });

  it('computes savings only across bookable options', () => {
    const rates = applyEligibility([rate('a', 100), rate('b', 130), rate('x', 20, { serviceable: false })], { isCod: false, codAmount: 0 }, now);
    const s = computeSavings(rates);
    expect(s.cheapestQuoteId).toBe('a');
    expect(s.byQuote.a.vsNextCheapest).toBe(30);
    expect(s.byQuote.a.vsMostExpensive).toBe(30);
    expect(s.byQuote.x).toBeUndefined();
  });

  it('rejects a zero price', () => {
    const [r] = applyEligibility([rate('z', 0)], { isCod: false, codAmount: 0 }, now);
    expect(r.ineligibleReasons.join()).toContain('no usable price');
  });
});

describe('resolveCodAmount', () => {
  it('is zero for prepaid, whatever the total', () => {
    expect(resolveCodAmount({ paymentMethod: 'online', totalAmount: '999.00' })).toEqual({ isCod: false, codAmount: 0 });
  });
  it('uses the order total (which includes the COD fee) for unpaid COD', () => {
    expect(resolveCodAmount({ paymentMethod: 'cod', paymentStatus: 'pending', totalAmount: '549.00' })).toEqual({ isCod: true, codAmount: 549 });
  });
  it('sends nothing to collect when a COD order is already captured', () => {
    expect(resolveCodAmount({ paymentMethod: 'cod', paymentStatus: 'captured', totalAmount: '549' }).codAmount).toBe(0);
  });
});

describe('pickDocumentFormat', () => {
  it('prefers PDF, honours a supported preference, returns null when nothing matches', () => {
    expect(pickDocumentFormat(['ZPL', 'PNG', 'PDF'])).toBe('PDF');
    expect(pickDocumentFormat(['ZPL', 'PNG'], 'ZPL')).toBe('ZPL');
    expect(pickDocumentFormat(['ZPL'], 'PDF')).toBe('ZPL');
    expect(pickDocumentFormat([])).toBeNull();
  });
});
