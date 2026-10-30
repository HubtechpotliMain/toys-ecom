/* eslint-disable @typescript-eslint/no-explicit-any -- hand-rolled in-memory fakes and loosely typed provider payload fixtures */
import { describe, expect, it } from 'vitest';
import {
  AMAZON_DEFAULT_WEIGHT_POLICY,
  buildPurchaseRequest,
  buildRatesRequest,
  chooseDocumentSpecification,
  classifyRateItems,
  findCodService,
  looksLikeFormat,
  parsePurchaseResponse,
  parseRatesResponse,
  parseTrackingResponse,
  preflightProblems,
  splitAddressLines,
  trackingDedupeKey,
  normalizeAmazonEvent,
} from '../src/modules/shipping/courier/amazon/amazon-mapper';
import type { ShipmentInput } from '../src/modules/shipping/courier/provider.types';

const pkg = {
  weightGrams: 2000, lengthCm: 40, widthCm: 30, heightCm: 20,
  packageType: 'BOX' as const, material: null, declaredValue: null, contents: null, fragile: false, instructions: null,
  entered: { weight: 2, weightUnit: 'kg' as const, length: 40, width: 30, height: 20, dimensionUnit: 'cm' as const },
};
const addr = (over: Record<string, unknown> = {}) => ({
  name: 'Asha Rao', line1: '12 MG Road', city: 'Bengaluru', state: 'Karnataka', postalCode: '560001', countryCode: 'IN', phone: '9876543210', ...over,
});
const input = (over: Partial<ShipmentInput> = {}): ShipmentInput => ({
  orderId: 'o1', orderNumber: 'KJ1001', isCod: false, codAmount: 0, orderValue: 799, currency: 'INR',
  from: addr({ name: 'Khilona WH', postalCode: '110001', city: 'Delhi', state: 'Delhi' }) as never,
  to: addr() as never,
  packages: [pkg],
  items: [{ name: 'Toy car', sku: 'SKU1', quantity: 2, unitPrice: 399.5 }],
  sellerGstin: '07ABCDE1234F1Z5',
  ...over,
});

describe('address mapping', () => {
  it('keeps each line within 60 chars on word boundaries', () => {
    const [l1, l2, l3] = splitAddressLines('Flat 402, Sunrise Apartments, Opposite City Mall, Near Metro Station, Sector 21, Dwarka');
    expect(l1.length).toBeLessThanOrEqual(60);
    expect((l2 ?? '').length).toBeLessThanOrEqual(60);
    expect((l3 ?? '').length).toBeLessThanOrEqual(60);
    expect(`${l1} ${l2 ?? ''} ${l3 ?? ''}`).toContain('Dwarka');
  });
});

describe('preflightProblems', () => {
  it('passes a clean prepaid single-package shipment', () => {
    expect(preflightProblems(input())).toEqual([]);
  });
  it('blocks multi-package, bad PIN, missing phone', () => {
    const p = preflightProblems(input({ packages: [pkg, pkg], to: addr({ postalCode: '5600', phone: '' }) as never }));
    expect(p.join(' ')).toContain('one package');
    expect(p.join(' ')).toContain('PIN');
    expect(p.join(' ')).toContain('phone');
  });
  it('never lets a prepaid order carry a COD amount, or a COD order carry none', () => {
    expect(preflightProblems(input({ isCod: false, codAmount: 500 })).join()).toContain('prepaid');
    expect(preflightProblems(input({ isCod: true, codAmount: 0 })).join()).toContain('no amount');
  });
});

describe('buildRatesRequest', () => {
  it('uses the EXTERNAL channel and canonical units', () => {
    const r = buildRatesRequest(input()) as Record<string, any>;
    expect(r.channelDetails).toEqual({ channelType: 'EXTERNAL' });
    expect(r.packages[0].weight).toEqual({ value: 2000, unit: 'GRAM' });
    expect(r.packages[0].dimensions).toEqual({ length: 40, width: 30, height: 20, unit: 'CENTIMETER' });
    expect(r.packages[0].insuredValue).toEqual({ value: 799, unit: 'INR' });
    expect(r.taxDetails).toEqual([{ taxType: 'GST', taxRegistrationNumber: '07ABCDE1234F1Z5' }]);
  });
  it('omits collectOnDelivery entirely for prepaid', () => {
    expect((buildRatesRequest(input()) as Record<string, unknown>).valueAddedServices).toBeUndefined();
  });
  it('sends the COD amount for COD', () => {
    const r = buildRatesRequest(input({ isCod: true, codAmount: 799 })) as Record<string, any>;
    expect(r.valueAddedServices.collectOnDelivery.amount).toEqual({ value: 799, unit: 'INR' });
  });
});

const rate = (over: Record<string, unknown> = {}) => ({
  rateId: 'rate-1',
  carrierId: 'ATS',
  carrierName: 'Amazon Shipping',
  serviceId: 'SWA-IN-OA',
  serviceName: 'Standard',
  billedWeight: { value: 5000, unit: 'GRAM' },
  totalCharge: { value: 100, unit: 'INR' },
  totalChargeWithAdjustments: { value: 118, unit: 'INR' },
  promise: { deliveryWindow: { start: '2026-11-03T00:00:00Z', end: '2026-11-04T00:00:00Z' }, pickupWindow: { start: '2026-10-31T09:00:00Z', end: '2026-10-31T18:00:00Z' } },
  requiresAdditionalInputs: false,
  supportedDocumentSpecifications: [
    { format: 'ZPL', size: { length: 6, width: 4, unit: 'INCH' }, printOptions: [{ supportedDPIs: [203, 300], supportedPageLayouts: ['DEFAULT'], supportedFileJoiningOptions: [false] }] },
    { format: 'PDF', size: { length: 8.27, width: 11.69, unit: 'INCH' }, printOptions: [{ supportedPageLayouts: ['DEFAULT'], supportedFileJoiningOptions: [false] }] },
    { format: 'PNG', size: { length: 6, width: 4, unit: 'INCH' }, printOptions: [{ supportedFileJoiningOptions: [false] }] },
  ],
  availableValueAddedServiceGroups: [{ groupId: 'COD', isRequired: false, valueAddedServices: [{ id: 'CollectOnDelivery', name: 'Collect on Delivery', cost: { value: 30, unit: 'INR' } }] }],
  rateItemList: [
    { rateItemID: 'BASE_RATE', rateItemType: 'MANDATORY', rateItemCharge: { value: 80, unit: 'INR' } },
    { rateItemID: 'FUEL_SURCHARGE', rateItemType: 'MANDATORY', rateItemCharge: { value: 10, unit: 'INR' } },
    { rateItemID: 'COD_CHARGE', rateItemType: 'MANDATORY', rateItemCharge: { value: 8, unit: 'INR' } },
    { rateItemID: 'INSURANCE', rateItemType: 'OPTIONAL', rateItemCharge: { value: 50, unit: 'INR' } },
    { rateItemID: 'SOMETHING_NEW', rateItemType: 'INCLUDED', rateItemCharge: { value: 5, unit: 'INR' } },
  ],
  ...over,
});

describe('parseRatesResponse', () => {
  const now = new Date('2026-10-30T10:00:00Z');
  const body = (rates: unknown[], extra: Record<string, unknown> = {}) => ({ payload: { requestToken: 'tok-1', rates, ...extra } });

  it('takes the courier total as authoritative and does not add GST on top', () => {
    const p = parseRatesResponse(body([rate()]), input(), AMAZON_DEFAULT_WEIGHT_POLICY, now);
    const r = p.rates[0]!.rate;
    expect(r.totalCharge).toBe(118);
    expect(r.totalIncludesGst).toBeNull();
    expect(r.gst).toBeNull();
    expect(r.priceKind).toBe('QUOTED');
  });

  it('counts only MANDATORY items and sorts them into buckets', () => {
    const c = classifyRateItems(rate().rateItemList);
    expect(c).toMatchObject({ base: 80, fuel: 10, cod: 8, other: 0 });
  });

  it('expires the quote 10 minutes after fetch (Amazon purchase window)', () => {
    const r = parseRatesResponse(body([rate()]), input(), AMAZON_DEFAULT_WEIGHT_POLICY, now).rates[0]!.rate;
    expect(r.expiresAt).toBe('2026-10-30T10:10:00.000Z');
  });

  it('carries the requestToken and rateId needed to book', () => {
    const p = parseRatesResponse(body([rate()]), input(), AMAZON_DEFAULT_WEIGHT_POLICY, now);
    expect(p.requestToken).toBe('tok-1');
    expect(p.rates[0]!.amazon.rateId).toBe('rate-1');
  });

  it('reports the courier-billed weight beside our own calculation', () => {
    const r = parseRatesResponse(body([rate()]), input(), AMAZON_DEFAULT_WEIGHT_POLICY, now).rates[0]!.rate;
    expect(r.chargeable.courierReportedKg).toBe(5);
    expect(r.chargeable.volumetricKg).toBe(4.8);
    expect(r.chargeable.verified).toBe(false);
  });

  it('marks a rate that needs extra inputs as not bookable', () => {
    const r = parseRatesResponse(body([rate({ requiresAdditionalInputs: true })]), input(), AMAZON_DEFAULT_WEIGHT_POLICY, now).rates[0]!.rate;
    expect(r.ineligibleReasons.join()).toContain('additional inputs');
  });

  it('warns instead of guessing when Amazon names no COD service', () => {
    const r = parseRatesResponse(body([rate({ availableValueAddedServiceGroups: [] })]), input({ isCod: true, codAmount: 799 }), AMAZON_DEFAULT_WEIGHT_POLICY, now).rates[0]!.rate;
    expect(r.warnings.join()).toContain('COD');
  });

  it('survives an unwrapped body and keeps ineligible services visible', () => {
    const p = parseRatesResponse(
      { requestToken: 't', rates: [rate()], ineligibleRates: [{ carrierName: 'X', serviceName: 'Y', ineligibilityReasons: [{ code: 'C', message: 'Too heavy' }] }] },
      input(), AMAZON_DEFAULT_WEIGHT_POLICY, now,
    );
    expect(p.rates).toHaveLength(1);
    expect(p.ineligible[0]).toEqual({ courierName: 'X', serviceName: 'Y', reasons: ['Too heavy'] });
  });
});

describe('label specification', () => {
  const specs = rate().supportedDocumentSpecifications as never;
  it('prefers PDF and omits dpi for PDF', () => {
    const s = chooseDocumentSpecification(specs, 'ANY')!;
    expect(s.format).toBe('PDF');
    expect('dpi' in s).toBe(false);
  });
  it('picks the 4x6 thermal spec when asked, PNG before ZPL', () => {
    expect(chooseDocumentSpecification(specs, 'THERMAL_4X6')!.format).toBe('PNG');
    expect(chooseDocumentSpecification(specs, 'THERMAL_4X6')!.size).toMatchObject({ length: 6, width: 4 });
  });
  it('sets a dpi only for ZPL', () => {
    const zplOnly = [(specs as any)[0]];
    expect(chooseDocumentSpecification(zplOnly as never)!.dpi).toBe(203);
  });
  it('never invents a spec', () => {
    expect(chooseDocumentSpecification([] as never)).toBeNull();
    expect(chooseDocumentSpecification(undefined)).toBeNull();
  });
});

describe('purchase', () => {
  it('requests the COD service Amazon named, and only for COD', () => {
    const a = rate() as never;
    expect(findCodService(a)).toEqual({ id: 'CollectOnDelivery' });
    const cod = buildPurchaseRequest({ requestToken: 't', rateId: 'r', amazonRate: a, isCod: true, preference: 'ANY' })!;
    expect(cod.requestedValueAddedServices).toEqual([{ id: 'CollectOnDelivery' }]);
    expect(buildPurchaseRequest({ requestToken: 't', rateId: 'r', amazonRate: a, isCod: false, preference: 'ANY' })!.requestedValueAddedServices).toBeUndefined();
  });
  it('returns null when the rate lists no label specification', () => {
    expect(buildPurchaseRequest({ requestToken: 't', rateId: 'r', amazonRate: rate({ supportedDocumentSpecifications: [] }) as never, isCod: false, preference: 'ANY' })).toBeNull();
  });
  it('decodes the label byte-for-byte and refuses a response without a shipment id', () => {
    const pdf = Buffer.from('%PDF-1.4 hello label');
    const out = parsePurchaseResponse({ payload: { shipmentId: 'S1', totalChargeWithAdjustments: { value: 118, unit: 'INR' }, packageDocumentDetails: [{ trackingId: 'T1', packageDocuments: [{ type: 'LABEL', format: 'PDF', contents: pdf.toString('base64') }] }] } });
    expect(out).toMatchObject({ shipmentId: 'S1', trackingId: 'T1', confirmedTotal: 118 });
    expect(out.documents[0]!.content.equals(pdf)).toBe(true);
    expect(() => parsePurchaseResponse({ payload: {} })).toThrow(/shipmentId/);
  });
  it('detects a label that is not the format Amazon claimed', () => {
    expect(looksLikeFormat('PDF', Buffer.from('%PDF-1.7 0123456789'))).toBe(true);
    expect(looksLikeFormat('PDF', Buffer.from('<html>error page</html>'))).toBe(false);
    expect(looksLikeFormat('PNG', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(true);
    expect(looksLikeFormat('ZPL', Buffer.from('^XA^FO50,50^FDhello^FS^XZ'))).toBe(true);
    expect(looksLikeFormat('PDF', Buffer.alloc(4))).toBe(false);
  });
});

describe('tracking', () => {
  const body = {
    payload: {
      trackingId: 'T1',
      summary: { status: 'InTransit' },
      promisedDeliveryDate: '2026-11-04T00:00:00Z',
      eventHistory: [
        { eventCode: 'PickupDone', eventTime: '2026-10-31T10:00:00Z', shipmentType: 'FORWARD', location: { postalCode: '110001', countryCode: 'IN' } },
        { eventCode: 'Undeliverable', eventTime: '2026-11-02T10:00:00Z', shipmentType: 'FORWARD' },
        { eventCode: 'Broken', eventTime: 'not-a-date' },
      ],
    },
  };
  it('drops unparseable events and keeps the rest', () => {
    const snap = parseTrackingResponse(body, 'T1');
    expect(snap.events).toHaveLength(2);
    expect(snap.summaryStatus).toBe('InTransit');
  });
  it('dedupe key is stable and distinguishes events', () => {
    const [a, b] = parseTrackingResponse(body, 'T1').events;
    expect(trackingDedupeKey('S', a!)).toBe(trackingDedupeKey('S', a!));
    expect(trackingDedupeKey('S', a!)).not.toBe(trackingDedupeKey('S', b!));
    expect(trackingDedupeKey('S', a!)).not.toBe(trackingDedupeKey('S2', a!));
  });
  it('normalizes forward and return legs', () => {
    expect(normalizeAmazonEvent('PickupDone')).toBe('PICKED_UP');
    expect(normalizeAmazonEvent('Delivered:RETURNS')).toBe('RTO_DELIVERED');
    expect(normalizeAmazonEvent('Mystery')).toBeNull();
  });
});
