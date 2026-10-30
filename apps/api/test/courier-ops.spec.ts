/* eslint-disable @typescript-eslint/no-explicit-any -- hand-rolled in-memory fakes and loosely typed provider payload fixtures */
import { describe, expect, it, vi } from 'vitest';
import { CircuitBreaker } from '../src/modules/shipping/courier/circuit-breaker';
import { bestCost, estimateSavings, reconcile, summarize, type ShipmentFact } from '../src/modules/shipping/courier/courier-analytics';
import { CourierTrackingService } from '../src/modules/shipping/courier/courier-tracking.service';
import { hashPackages } from '../src/modules/shipping/courier/package-hash';
import { resolveShipmentPackage } from '../src/modules/shipping/shipment-package';

const fact = (over: Partial<ShipmentFact> = {}): ShipmentFact => ({
  id: 's1', orderId: 'o1', provider: 'amazon_shipping', carrierName: 'Amazon', status: 'DELIVERED', paymentMode: 'PREPAID',
  destinationState: 'Karnataka', quotedTotal: 100, confirmedTotal: 100, invoicedTotal: null, chargeableKg: 1, courierBilledGrams: null,
  createdAt: new Date('2026-10-01T00:00:00Z'), deliveredAt: new Date('2026-10-05T00:00:00Z'), ...over,
});

describe('CircuitBreaker', () => {
  it('opens after the threshold, rejects fast, then lets one probe through', () => {
    let t = 0;
    const b = new CircuitBreaker(3, 1000, () => t);
    expect(b.canPass()).toBe(true);
    b.failure(); b.failure();
    expect(b.state).toBe('closed');
    b.failure();
    expect(b.state).toBe('open');
    expect(b.canPass()).toBe(false);
    t = 1500;
    expect(b.state).toBe('half-open');
    expect(b.canPass()).toBe(true); // the probe
    expect(b.canPass()).toBe(false); // only one
    b.success();
    expect(b.state).toBe('closed');
  });
});

describe('package hash', () => {
  it('changes with any measurement and ignores handling notes', () => {
    const base = { weightGrams: 1000, lengthCm: 10, widthCm: 10, heightCm: 10 };
    expect(hashPackages([base])).toBe(hashPackages([{ ...base }]));
    expect(hashPackages([base])).not.toBe(hashPackages([{ ...base, weightGrams: 1001 }]));
    expect(hashPackages([base])).not.toBe(hashPackages([{ ...base, heightCm: 11 }]));
    expect(hashPackages([base])).not.toBe(hashPackages([base, base]));
  });
});

describe('resolveShipmentPackage with an admin package', () => {
  const variants = [{ variant: { id: 'v', weightGrams: 400, lengthCm: '20', widthCm: '15', heightCm: '10' } as never }];
  const items = [{ variantId: 'v', quantity: 1 }];
  it('ADMIN_PACKAGE outranks measured packing, an override and the catalogue', () => {
    const r = resolveShipmentPackage({
      items, variants,
      packing: { packageWeightKg: '0.9', lengthCm: '30', breadthCm: '20', heightCm: '15' },
      override: { packageWeightKg: '0.8', lengthCm: '25', breadthCm: '18', heightCm: '12' },
      adminPackage: { weightGrams: 1234, lengthCm: 31, widthCm: 21, heightCm: 11 },
    });
    expect(r.package).toMatchObject({ source: 'ADMIN_PACKAGE', weightGrams: 1234, lengthCm: 31 });
  });
  it('falls back exactly as before when no admin package exists', () => {
    const r = resolveShipmentPackage({ items, variants, packing: { packageWeightKg: '0.9', lengthCm: '30', breadthCm: '20', heightCm: '15' }, adminPackage: null });
    expect(r.package?.source).toBe('MEASURED_PACKING');
    expect(resolveShipmentPackage({ items, variants }).package?.source).toBe('VARIANT_DEFAULT');
  });
  it('never mixes an incomplete admin package with other sources field by field', () => {
    const r = resolveShipmentPackage({ items, variants, adminPackage: { weightGrams: 1000, lengthCm: 0, widthCm: 10, heightCm: 10 } });
    expect(r.package?.source).toBe('VARIANT_DEFAULT');
  });
});

describe('analytics', () => {
  it('prefers invoiced over confirmed over quoted cost', () => {
    expect(bestCost(fact({ invoicedTotal: 130 }))).toEqual({ value: 130, kind: 'INVOICED' });
    expect(bestCost(fact())).toEqual({ value: 100, kind: 'CONFIRMED_BOOKING' });
    expect(bestCost(fact({ confirmedTotal: null }))).toEqual({ value: 100, kind: 'QUOTED' });
    expect(bestCost(fact({ confirmedTotal: null, quotedTotal: null }))).toBeNull();
  });

  it('summarizes RTO, delivery success, COD vs prepaid and discloses the cost basis', () => {
    const s = summarize([
      fact({ id: '1', status: 'DELIVERED', paymentMode: 'COD', confirmedTotal: 120, quotedTotal: 120 }),
      fact({ id: '2', status: 'DELIVERED', invoicedTotal: 80 }),
      fact({ id: '3', status: 'RTO_DELIVERED', provider: 'shiprocket', carrierName: 'Delhivery' }),
      fact({ id: '4', status: 'CANCELLED' }),
    ]);
    expect(s.totalShipments).toBe(3);
    expect(s.cancelled).toBe(1);
    expect(s.rtoPercent).toBeCloseTo(33.33, 1); // 1 of 3 live shipments went back to origin
    expect(s.deliverySuccessPercent).toBeCloseTo(66.67, 1);
    expect(s.costBasis).toEqual({ invoiced: 1, confirmedAtBooking: 2, quotedOnly: 0 });
    expect(s.byPaymentMode.find((g) => g.key === 'COD')?.averageCost).toBe(120);
  });

  it('estimates savings only from comparable quotes of the same fetch', () => {
    const booked = { quoteId: 'a', orderId: 'o1', packageHash: 'h', totalCharge: 100, createdAt: new Date('2026-10-30T10:00:00Z') };
    const q = (over: object) => ({ quoteId: 'b', orderId: 'o1', provider: 'shiprocket', totalCharge: 130, packageHash: 'h', bookable: true, createdAt: new Date('2026-10-30T10:00:30Z'), ...over });
    expect(estimateSavings(booked, [q({})])).toMatchObject({ estimatedSaving: 30, estimate: true });
    expect(estimateSavings(booked, [q({ packageHash: 'other' })])).toBeNull();
    expect(estimateSavings(booked, [q({ bookable: false })])).toBeNull();
    expect(estimateSavings(booked, [q({ createdAt: new Date('2026-10-30T12:00:00Z') })])).toBeNull();
    expect(estimateSavings(booked, [q({ totalCharge: 90 })])!.estimatedSaving).toBe(-10);
  });
});

describe('reconcile', () => {
  it('flags under-quoting and extra fees beyond tolerance', () => {
    const r = reconcile(fact({ invoicedTotal: 140 }));
    expect(r.difference).toBe(40);
    expect(r.flags.map((f) => f.kind)).toEqual(expect.arrayContaining(['UNDERQUOTED', 'ADDITIONAL_FEES']));
  });
  it('ignores rounding noise', () => {
    expect(reconcile(fact({ invoicedTotal: 101 })).flags).toHaveLength(0);
  });
  it('flags a weight discrepancy only when both weights are known', () => {
    expect(reconcile(fact({ invoicedTotal: 100, courierBilledGrams: 2500, chargeableKg: 1 })).flags.map((f) => f.kind)).toContain('WEIGHT_DISCREPANCY');
    expect(reconcile(fact({ invoicedTotal: 100, courierBilledGrams: null })).flags).toHaveLength(0);
  });
  it('reminds when a delivered shipment has no invoice yet', () => {
    expect(reconcile(fact()).flags.map((f) => f.kind)).toEqual(['NOT_YET_INVOICED']);
  });
});

// ─── Tracking: out-of-order, replayed and terminal events ─────────────────────
function trackingHarness(initialStatus: string, events: Array<{ code: string; at: string }>, summary: string | null = null) {
  const shipment: any = { id: 's1', orderId: 'o1', provider: 'amazon_shipping', status: initialStatus, trackingId: 'T1', carrierId: 'ATS' };
  const seen = new Set<string>();
  const repo = {
    getShipment: async () => shipment,
    insertTrackingEvent: async (v: any) => { if (seen.has(v.dedupeKey)) return false; seen.add(v.dedupeKey); return true; },
    transitionShipmentStatus: async (_id: string, from: string[], to: string) => { if (!from.includes(shipment.status)) return null; shipment.status = to; return shipment; },
    updateShipment: async (_id: string, v: any) => Object.assign(shipment, v),
  };
  const provider = {
    capabilities: { trackingPush: false, tracking: true },
    track: async () => ({ trackingId: 'T1', summaryStatus: summary, promisedDeliveryDate: null, raw: {}, events: events.map((e) => ({ providerCode: e.code, description: e.code, occurredAt: new Date(e.at), location: null, raw: {} })) }),
  };
  const engine = { transition: vi.fn(async () => undefined) };
  const svc = new CourierTrackingService(
    repo as never,
    { get: () => provider, all: () => [] } as never,
    { findById: async () => [{ id: 'o1', status: 'ready_to_ship' }], markItemsShipped: async () => undefined } as never,
    engine as never,
    { sendShipmentUpdate: vi.fn(async () => undefined) } as never,
    { incr: async () => 1, del: async () => undefined } as never,
  );
  return { svc, shipment, engine };
}

describe('CourierTrackingService.syncShipment', () => {
  it('walks forward through a full history delivered out of order', async () => {
    const t = trackingHarness('BOOKED', [
      { code: 'Delivered', at: '2026-11-03T10:00:00Z' },
      { code: 'PickupDone', at: '2026-10-31T10:00:00Z' },
    ]);
    const r = await t.svc.syncShipment('s1');
    expect(r.status).toBe('DELIVERED');
    expect(t.shipment.status).toBe('DELIVERED');
    expect(r.newEvents).toBe(2);
  });

  it('is idempotent: polling the same history twice adds nothing', async () => {
    const t = trackingHarness('BOOKED', [{ code: 'PickupDone', at: '2026-10-31T10:00:00Z' }]);
    await t.svc.syncShipment('s1');
    t.shipment.status = 'BOOKED';
    const again = await t.svc.syncShipment('s1');
    expect(again.newEvents).toBe(0);
  });

  it('an old event never overwrites a newer state', async () => {
    const t = trackingHarness('OUT_FOR_DELIVERY', [{ code: 'PickupDone', at: '2026-10-31T10:00:00Z' }]);
    const r = await t.svc.syncShipment('s1');
    expect(r.changed).toBe(false);
    expect(t.shipment.status).toBe('OUT_FOR_DELIVERY');
  });

  it('does not touch a delivered shipment', async () => {
    const t = trackingHarness('DELIVERED', [{ code: 'PickupDone', at: '2026-10-31T10:00:00Z' }]);
    expect((await t.svc.syncShipment('s1')).changed).toBe(false);
  });

  it('stores unknown codes without inventing a status', async () => {
    const t = trackingHarness('BOOKED', [{ code: 'SomeNewCode', at: '2026-10-31T10:00:00Z' }]);
    const r = await t.svc.syncShipment('s1');
    expect(r.status).toBe('BOOKED');
    expect(r.newEvents).toBe(1);
  });

  it('drives the order to delivered exactly once', async () => {
    const t = trackingHarness('IN_TRANSIT', [{ code: 'Delivered', at: '2026-11-03T10:00:00Z' }]);
    await t.svc.syncShipment('s1');
    expect(t.engine.transition).toHaveBeenCalledTimes(1);
    expect(t.engine.transition).toHaveBeenCalledWith(expect.objectContaining({ toStatus: 'delivered' }));
  });

  it('records a failed poll on the shipment and rethrows', async () => {
    const t = trackingHarness('BOOKED', []);
    (t.svc as any).registry = { get: () => ({ capabilities: { trackingPush: false }, track: async () => { throw new Error('boom'); } }) };
    await expect(t.svc.syncShipment('s1')).rejects.toThrow('boom');
    expect(t.shipment.trackingSyncError).toBe('boom');
  });
});


describe('mergeLabelDocuments', async () => {
  const { PDFDocument } = await import('pdf-lib');
  const { mergeLabelDocuments } = await import('../src/modules/shipping/courier/label-merge');

  async function pdf(pages: number) {
    const d = await PDFDocument.create();
    for (let i = 0; i < pages; i++) d.addPage([288, 432]);
    return Buffer.from(await d.save());
  }

  it('concatenates PDF labels page for page and reports what it skipped', async () => {
    const r = await mergeLabelDocuments([
      { shipmentId: 'a', label: 'a.pdf', format: 'PDF', bytes: await pdf(1) },
      { shipmentId: 'b', label: 'b.pdf', format: 'PDF', bytes: await pdf(2) },
      { shipmentId: 'z', label: 'z.zpl', format: 'ZPL', bytes: Buffer.from('^XA^XZ') },
      { shipmentId: 'bad', label: 'bad.pdf', format: 'PDF', bytes: Buffer.from('not a pdf at all') },
    ]);
    expect(r.included).toEqual(['a', 'b']);
    expect(r.skipped.map((s) => s.shipmentId).sort()).toEqual(['bad', 'z']);
    expect((await PDFDocument.load(r.pdf!)).getPageCount()).toBe(3);
  });

  it('returns no document when nothing is printable', async () => {
    const r = await mergeLabelDocuments([{ shipmentId: 'z', label: 'z', format: 'ZPL', bytes: Buffer.from('^XA') }]);
    expect(r.pdf).toBeNull();
  });
});
