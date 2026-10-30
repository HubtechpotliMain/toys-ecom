/* eslint-disable @typescript-eslint/no-explicit-any -- hand-rolled in-memory fakes and loosely typed provider payload fixtures */
import { describe, expect, it, vi } from 'vitest';
import { CourierBookingService } from '../src/modules/shipping/courier/courier-booking.service';
import { OutcomeUncertainError, ProviderRejectedError } from '../src/modules/shipping/courier/provider.types';
import { computeChargeable } from '../src/modules/shipping/courier/package-engine';

const POLICY = { volumetricDivisor: 5000, slabKg: 0.5, rounding: 'CEIL_TO_SLAB' as const, verified: true, source: 't' };
const PKG = { weightGrams: 2000, lengthCm: 40, widthCm: 30, heightCm: 20 };

const uniq = (code = '23505') => Object.assign(new Error('duplicate key'), { code });

/** In-memory stand-in that enforces the same two unique constraints as the real table. */
function makeRepo() {
  const shipments: any[] = [];
  const quotes = new Map<string, any>();
  let seq = 0;
  const repo = {
    quotes,
    shipments,
    getQuote: async (id: string) => quotes.get(id) ?? null,
    markQuoteBooked: async (id: string) => { quotes.get(id).bookedAt = new Date(); },
    insertShipment: async (v: any) => {
      if (shipments.some((s) => s.idempotencyKey === v.idempotencyKey)) throw uniq();
      if (shipments.some((s) => s.orderId === v.orderId && !['CANCELLED', 'FAILED'].includes(s.status))) throw uniq();
      const row = { id: `ship-${++seq}`, createdAt: new Date(), updatedAt: new Date(), providerShipmentId: null, trackingId: null, ...v };
      shipments.push(row);
      return [row];
    },
    getShipmentByKey: async (k: string) => shipments.find((s) => s.idempotencyKey === k) ?? null,
    getActiveShipmentForOrder: async (o: string) => shipments.find((s) => s.orderId === o && !['CANCELLED', 'FAILED'].includes(s.status)) ?? null,
    getShipment: async (id: string) => shipments.find((s) => s.id === id) ?? null,
    updateShipment: async (id: string, v: any) => Object.assign(shipments.find((s) => s.id === id), v),
    transitionShipmentStatus: async (id: string, from: string[], to: string, extra: any = {}) => {
      const s = shipments.find((x) => x.id === id);
      if (!s || !from.includes(s.status)) return null;
      return Object.assign(s, extra, { status: to });
    },
    insertAttempt: vi.fn(async () => undefined),
    listShipmentsForOrder: async (o: string) => shipments.filter((s) => s.orderId === o),
    listDocuments: async () => [],
    listTrackingEvents: async () => [],
    listAttempts: async () => [],
  };
  return repo;
}

function setup(opts: { book?: (...a: any[]) => Promise<any>; cod?: boolean; orderOver?: Record<string, unknown> } = {}) {
  const repo = makeRepo();
  const order = { id: 'o1', orderNumber: 'KJ1', status: 'packed', paymentMethod: opts.cod ? 'cod' : 'online', paymentStatus: opts.cod ? 'pending' : 'captured', totalAmount: '799.00', ...opts.orderOver };
  const input = { orderId: 'o1', orderNumber: 'KJ1', isCod: !!opts.cod, codAmount: opts.cod ? 799 : 0, orderValue: 799, currency: 'INR', packages: [PKG], to: { postalCode: '560001', state: 'Karnataka' } };
  const rates = { buildShipmentInput: vi.fn(async () => ({ input, packageHash: 'hash-1', order })) };

  const book = vi.fn(
    opts.book ??
      (async () => ({
        providerShipmentId: 'AMZ-1', trackingId: 'TRK-1', carrierId: 'ATS', carrierName: 'Amazon Shipping', confirmedTotal: 118,
        documents: [{ type: 'LABEL', format: 'PDF', content: Buffer.from('%PDF-1.4 label bytes') }], raw: {},
      })),
  );
  const provider = {
    key: 'amazon_shipping', displayName: 'Amazon Shipping', book,
    capabilities: { cancel: true }, cancel: vi.fn(async () => undefined),
    describe: async () => ({ enabled: true, configured: true, verified: true, requiresVerification: true, displayName: 'Amazon Shipping' }),
  };
  const registry = { get: () => provider };
  const documents = { store: vi.fn(async () => true) };
  const orderEngine = { transition: vi.fn(async () => undefined), appendNote: vi.fn(async () => undefined) };

  const svc = new CourierBookingService(
    { findById: async () => [order] } as never,
    orderEngine as never,
    { assertPaymentSettled: async () => undefined } as never,
    { findByOrder: async () => [] } as never,
    {} as never,
    repo as never,
    registry as never,
    documents as never,
    rates as never,
  );

  const addQuote = (id: string, over: Record<string, unknown> = {}) => {
    const rate = {
      quoteId: id, provider: 'amazon_shipping', providerName: 'Amazon Shipping', courierId: 'ATS', courierName: 'Amazon Shipping',
      serviceId: 'S', serviceName: 'Standard', currency: 'INR', totalCharge: 118, serviceable: true, codSupported: true, prepaidSupported: true,
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(), chargeable: computeChargeable([PKG], POLICY), warnings: [], ineligibleReasons: [],
    };
    repo.quotes.set(id, {
      id, orderId: 'o1', provider: 'amazon_shipping', totalCharge: '118.00', codAmount: opts.cod ? '799.00' : '0.00', packageHash: 'hash-1',
      providerRequestRef: 'tok', providerRateRef: 'rate', rawRate: { rateId: 'rate' }, bookedAt: null, rate, ...over,
    });
  };
  return { svc, repo, provider, book, documents, orderEngine, addQuote, rates };
}

const dto = (quoteId = 'q1', expectedTotal = 118) => ({ quoteId, expectedTotal });

describe('CourierBookingService.book', () => {
  it('books once, stores the label, binds the quote and moves the order', async () => {
    const t = setup();
    t.addQuote('q1');
    const res: any = await t.svc.book('o1', dto(), 'admin-1');
    expect(t.book).toHaveBeenCalledTimes(1);
    expect(t.repo.shipments[0]).toMatchObject({ status: 'LABEL_GENERATED', trackingId: 'TRK-1', confirmedTotal: '118.00', paymentMode: 'PREPAID', codAmount: '0.00' });
    expect(t.documents.store).toHaveBeenCalledTimes(1);
    expect(t.repo.quotes.get('q1').bookedAt).toBeInstanceOf(Date);
    expect(t.orderEngine.transition).toHaveBeenCalledWith(expect.objectContaining({ toStatus: 'ready_to_ship' }));
    expect(res.active.trackingId).toBe('TRK-1');
  });

  it('a double click cannot reach the courier twice', async () => {
    const t = setup({ book: () => new Promise((r) => setTimeout(() => r({ providerShipmentId: 'A', trackingId: 'T', carrierId: 'ATS', carrierName: 'x', confirmedTotal: 118, documents: [], raw: {} }), 30)) });
    t.addQuote('q1');
    const [a, b] = await Promise.allSettled([t.svc.book('o1', dto(), 'a'), t.svc.book('o1', dto(), 'b')]);
    expect(t.book).toHaveBeenCalledTimes(1);
    expect([a.status, b.status].sort()).toEqual(['fulfilled', 'rejected']);
    const rejected: any = [a, b].find((x) => x.status === 'rejected');
    expect(rejected.reason.getResponse().code).toBe('BOOKING_IN_PROGRESS');
  });

  it('two different quotes for one order cannot both book', async () => {
    const t = setup();
    t.addQuote('q1');
    t.addQuote('q2');
    await t.svc.book('o1', dto('q1'), 'a');
    await expect(t.svc.book('o1', dto('q2'), 'a')).rejects.toMatchObject({ response: { code: 'ORDER_ALREADY_BOOKED' } });
    expect(t.book).toHaveBeenCalledTimes(1);
  });

  it('a timeout leaves the booking uncertain and blocks a re-book until a human resolves it', async () => {
    const t = setup({ book: async () => { throw new OutcomeUncertainError('Amazon did not respond within 20s'); } });
    t.addQuote('q1');
    t.addQuote('q2');
    await expect(t.svc.book('o1', dto('q1'), 'a')).rejects.toMatchObject({ response: { code: 'BOOKING_OUTCOME_UNCERTAIN' } });
    expect(t.repo.shipments[0].status).toBe('BOOKING_UNCERTAIN');
    // same quote, and a fresh quote, are both refused — neither may reach the courier
    await expect(t.svc.book('o1', dto('q1'), 'a')).rejects.toBeTruthy();
    await expect(t.svc.book('o1', dto('q2'), 'a')).rejects.toMatchObject({ response: { code: 'ORDER_ALREADY_BOOKED' } });
    expect(t.book).toHaveBeenCalledTimes(1);

    // an admin checks Amazon, finds nothing, releases it — now a new quote may book
    await t.svc.resolveUncertain('ship-1', { action: 'RELEASE', reason: 'Checked Amazon, no shipment exists' }, 'admin');
    expect(t.repo.shipments[0].status).toBe('FAILED');
  });

  it('attaching an uncertain booking records the courier ids instead of re-booking', async () => {
    const t = setup({ book: async () => { throw new OutcomeUncertainError('timeout'); } });
    t.addQuote('q1');
    await expect(t.svc.book('o1', dto(), 'a')).rejects.toBeTruthy();
    await t.svc.resolveUncertain('ship-1', { action: 'ATTACH', reason: 'Found in Amazon portal', providerShipmentId: 'AMZ-9', trackingId: 'T9' }, 'admin');
    expect(t.repo.shipments[0]).toMatchObject({ status: 'BOOKED', providerShipmentId: 'AMZ-9', trackingId: 'T9' });
  });

  it('a definite rejection frees the slot so the order can be booked again', async () => {
    let n = 0;
    const t = setup({
      book: async () => {
        if (++n === 1) throw new ProviderRejectedError('Weight exceeds limit', 'INVALID_INPUT');
        return { providerShipmentId: 'A', trackingId: 'T', carrierId: 'ATS', carrierName: 'x', confirmedTotal: 118, documents: [], raw: {} };
      },
    });
    t.addQuote('q1');
    t.addQuote('q2');
    await expect(t.svc.book('o1', dto('q1'), 'a')).rejects.toMatchObject({ response: { code: 'INVALID_INPUT' } });
    expect(t.repo.shipments[0].status).toBe('FAILED');
    await expect(t.svc.book('o1', dto('q2'), 'a')).resolves.toBeTruthy();
    // the failed quote cannot be replayed
    await expect(t.svc.book('o1', dto('q1'), 'a')).rejects.toMatchObject({ response: { code: 'QUOTE_ALREADY_USED' } });
  });

  it('maps Amazon TOKEN_EXPIRED to a clear expired-quote error', async () => {
    const t = setup({ book: async () => { throw new ProviderRejectedError('Token expired', 'TOKEN_EXPIRED'); } });
    t.addQuote('q1');
    await expect(t.svc.book('o1', dto(), 'a')).rejects.toMatchObject({ response: { code: 'QUOTE_EXPIRED' } });
  });

  it('refuses a quote fetched for a different parcel', async () => {
    const t = setup();
    t.addQuote('q1', { packageHash: 'old-hash' });
    await expect(t.svc.book('o1', dto(), 'a')).rejects.toMatchObject({ response: { code: 'STALE_QUOTE_PACKAGE_CHANGED' } });
    expect(t.book).not.toHaveBeenCalled();
  });

  it('refuses when the price the admin saw differs from the stored quote', async () => {
    const t = setup();
    t.addQuote('q1');
    await expect(t.svc.book('o1', dto('q1', 99), 'a')).rejects.toMatchObject({ response: { code: 'PRICE_MISMATCH' } });
    expect(t.book).not.toHaveBeenCalled();
  });

  it('refuses an expired quote', async () => {
    const t = setup();
    t.addQuote('q1');
    t.repo.quotes.get('q1').rate.expiresAt = new Date(Date.now() - 1000).toISOString();
    await expect(t.svc.book('o1', dto(), 'a')).rejects.toMatchObject({ response: { code: 'QUOTE_NOT_BOOKABLE' } });
  });

  it('refuses when COD to collect changed since the quote', async () => {
    const t = setup({ cod: true });
    t.addQuote('q1', { codAmount: '500.00' });
    await expect(t.svc.book('o1', dto(), 'a')).rejects.toMatchObject({ response: { code: 'COD_MISMATCH' } });
  });

  it('books COD with the amount from the order, and records the payment mode', async () => {
    const t = setup({ cod: true });
    t.addQuote('q1');
    await t.svc.book('o1', dto(), 'a');
    expect(t.repo.shipments[0]).toMatchObject({ paymentMode: 'COD', codAmount: '799.00' });
  });

  it('keeps the booking and warns when the label cannot be stored', async () => {
    const t = setup();
    t.documents.store.mockResolvedValueOnce(false);
    t.addQuote('q1');
    const res: any = await t.svc.book('o1', dto(), 'a');
    expect(t.repo.shipments[0].status).toBe('BOOKED');
    expect(res.warnings.join()).toContain('label');
  });
});

describe('CourierBookingService.cancel', () => {
  async function booked() {
    const t = setup();
    t.addQuote('q1');
    await t.svc.book('o1', dto(), 'a');
    return t;
  }

  it('requires a reason and cancels at the courier, releasing the slot', async () => {
    const t = await booked();
    await expect(t.svc.cancel('ship-1', 'x', 'a')).rejects.toBeTruthy();
    await t.svc.cancel('ship-1', 'Wrong dimensions entered', 'a');
    expect(t.provider.cancel).toHaveBeenCalledWith({ providerShipmentId: 'AMZ-1' });
    expect(t.repo.shipments[0]).toMatchObject({ status: 'CANCELLED', cancelReason: 'Wrong dimensions entered' });
    // slot is free: a new booking is now possible
    t.addQuote('q2');
    await expect(t.svc.book('o1', dto('q2'), 'a')).resolves.toBeTruthy();
  });

  it('does not cancel a parcel that is already in transit', async () => {
    const t = await booked();
    t.repo.shipments[0].status = 'IN_TRANSIT';
    await expect(t.svc.cancel('ship-1', 'changed my mind', 'a')).rejects.toBeTruthy();
    expect(t.provider.cancel).not.toHaveBeenCalled();
  });

  it('restores the shipment when the courier refuses the cancellation', async () => {
    const t = await booked();
    t.provider.cancel.mockRejectedValueOnce(new ProviderRejectedError('Already picked up', 'CANNOT_CANCEL'));
    await expect(t.svc.cancel('ship-1', 'Wrong dimensions', 'a')).rejects.toBeTruthy();
    expect(t.repo.shipments[0].status).toBe('LABEL_GENERATED');
  });

  it('two simultaneous cancels reach the courier once', async () => {
    const t = await booked();
    const results = await Promise.allSettled([t.svc.cancel('ship-1', 'Wrong dimensions', 'a'), t.svc.cancel('ship-1', 'Wrong dimensions', 'b')]);
    expect(t.provider.cancel).toHaveBeenCalledTimes(1);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
});
