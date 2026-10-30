/**
 * Pure shipping analytics and reconciliation maths.
 *
 * Kept free of I/O so each figure can be unit-tested. The two rules that matter:
 *  - "estimated savings" are quote-vs-quote on the SAME order and parcel and are
 *    always labelled estimates — only an invoice makes a cost real;
 *  - a discrepancy is only reported when both sides of the comparison exist.
 */

export interface ShipmentFact {
  id: string;
  orderId: string;
  provider: string;
  carrierName: string | null;
  status: string;
  paymentMode: string;
  destinationState: string | null;
  quotedTotal: number | null;
  confirmedTotal: number | null;
  invoicedTotal: number | null;
  chargeableKg: number | null;
  courierBilledGrams: number | null;
  createdAt: Date;
  deliveredAt: Date | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;
const avg = (xs: number[]) => (xs.length ? round2(xs.reduce((a, b) => a + b, 0) / xs.length) : null);

/** The best-known cost of a shipment: invoiced > confirmed at booking > quoted. */
export function bestCost(s: ShipmentFact): { value: number; kind: 'INVOICED' | 'CONFIRMED_BOOKING' | 'QUOTED' } | null {
  if (s.invoicedTotal !== null) return { value: s.invoicedTotal, kind: 'INVOICED' };
  if (s.confirmedTotal !== null) return { value: s.confirmedTotal, kind: 'CONFIRMED_BOOKING' };
  if (s.quotedTotal !== null) return { value: s.quotedTotal, kind: 'QUOTED' };
  return null;
}

const SLABS = [
  { label: '≤0.5 kg', max: 0.5 },
  { label: '0.5–1 kg', max: 1 },
  { label: '1–2 kg', max: 2 },
  { label: '2–5 kg', max: 5 },
  { label: '>5 kg', max: Infinity },
];

export function summarize(shipments: ShipmentFact[]) {
  const live = shipments.filter((s) => s.status !== 'CANCELLED');
  const costed = live.map((s) => ({ s, c: bestCost(s) })).filter((x): x is { s: ShipmentFact; c: NonNullable<ReturnType<typeof bestCost>> } => x.c !== null);

  const byGroup = <K extends string>(keyOf: (s: ShipmentFact) => K | null) => {
    const m = new Map<K, number[]>();
    for (const { s, c } of costed) {
      const k = keyOf(s);
      if (k === null) continue;
      m.set(k, [...(m.get(k) ?? []), c.value]);
    }
    return [...m.entries()].map(([key, v]) => ({ key, count: v.length, averageCost: avg(v) })).sort((a, b) => b.count - a.count);
  };

  const rto = live.filter((s) => s.status.startsWith('RTO_')).length;
  const delivered = live.filter((s) => s.status === 'DELIVERED').length;
  const closed = delivered + live.filter((s) => s.status === 'RTO_DELIVERED').length;
  const days = live.filter((s) => s.deliveredAt).map((s) => (s.deliveredAt!.getTime() - s.createdAt.getTime()) / 86_400_000);

  return {
    totalShipments: live.length,
    cancelled: shipments.length - live.length,
    averageCost: avg(costed.map((x) => x.c.value)),
    /** How much of the average rests on real invoices vs quotes — never hide that. */
    costBasis: {
      invoiced: costed.filter((x) => x.c.kind === 'INVOICED').length,
      confirmedAtBooking: costed.filter((x) => x.c.kind === 'CONFIRMED_BOOKING').length,
      quotedOnly: costed.filter((x) => x.c.kind === 'QUOTED').length,
    },
    byProvider: byGroup((s) => s.provider),
    byCourier: byGroup((s) => (s.carrierName ? `${s.provider}:${s.carrierName}` : null)),
    byPaymentMode: byGroup((s) => s.paymentMode),
    byDestinationState: byGroup((s) => s.destinationState),
    byWeightSlab: SLABS.map((slab, i) => {
      const lo = SLABS[i - 1]?.max ?? 0;
      const vals = costed.filter(({ s }) => s.chargeableKg !== null && s.chargeableKg > lo && s.chargeableKg <= slab.max).map((x) => x.c.value);
      return { key: slab.label, count: vals.length, averageCost: avg(vals) };
    }),
    rtoPercent: live.length ? round2((rto / live.length) * 100) : null,
    deliverySuccessPercent: closed ? round2((delivered / closed) * 100) : null,
    averageDeliveryDays: avg(days),
  };
}

export interface QuoteFact {
  quoteId: string;
  orderId: string;
  provider: string;
  totalCharge: number;
  packageHash: string;
  bookable: boolean;
  createdAt: Date;
}

/**
 * Estimated saving of the booked option against the cheapest OTHER bookable quote
 * fetched together with it (same order, same parcel, same fetch window).
 * Positive = cheaper than the alternative; negative = the admin chose to pay
 * more (usually for speed). Always an estimate: it compares quotes, not invoices.
 */
export function estimateSavings(booked: { quoteId: string; orderId: string; packageHash: string; totalCharge: number; createdAt: Date }, quotes: QuoteFact[], windowMs = 5 * 60_000) {
  const alternatives = quotes.filter(
    (q) =>
      q.orderId === booked.orderId &&
      q.quoteId !== booked.quoteId &&
      q.packageHash === booked.packageHash &&
      q.bookable &&
      Math.abs(q.createdAt.getTime() - booked.createdAt.getTime()) <= windowMs,
  );
  if (!alternatives.length) return null;
  const cheapest = alternatives.reduce((a, b) => (b.totalCharge < a.totalCharge ? b : a));
  return { alternativeProvider: cheapest.provider, alternativeTotal: cheapest.totalCharge, estimatedSaving: round2(cheapest.totalCharge - booked.totalCharge), estimate: true as const };
}

export type DiscrepancyKind = 'UNDERQUOTED' | 'OVERQUOTED' | 'WEIGHT_DISCREPANCY' | 'ADDITIONAL_FEES' | 'NOT_YET_INVOICED';

/**
 * Compares what we expected to pay with what the courier billed.
 * Tolerance is the larger of ₹1 or 2%, so rounding does not drown real findings.
 */
export function reconcile(s: ShipmentFact, slabKg = 0.5) {
  const expected = s.confirmedTotal ?? s.quotedTotal;
  const flags: Array<{ kind: DiscrepancyKind; detail: string }> = [];

  if (s.invoicedTotal === null) {
    if (s.status === 'DELIVERED' || s.status === 'RTO_DELIVERED') flags.push({ kind: 'NOT_YET_INVOICED', detail: 'Delivered, but no courier invoice amount recorded yet.' });
    return { expected, invoiced: null, difference: null, flags };
  }

  if (expected !== null) {
    const diff = round2(s.invoicedTotal - expected);
    const tolerance = Math.max(1, expected * 0.02);
    if (diff > tolerance) {
      flags.push({ kind: 'UNDERQUOTED', detail: `Billed ₹${s.invoicedTotal} against ₹${expected} expected (+₹${diff}).` });
      flags.push({ kind: 'ADDITIONAL_FEES', detail: `₹${diff} of extra charges to identify on the courier invoice.` });
    } else if (diff < -tolerance) {
      flags.push({ kind: 'OVERQUOTED', detail: `Billed ₹${s.invoicedTotal} against ₹${expected} expected (−₹${Math.abs(diff)}).` });
    }
  }

  if (s.courierBilledGrams !== null && s.chargeableKg !== null) {
    const ours = s.chargeableKg * 1000;
    if (Math.abs(s.courierBilledGrams - ours) >= slabKg * 1000) {
      flags.push({
        kind: 'WEIGHT_DISCREPANCY',
        detail: `Courier billed ${s.courierBilledGrams} g; we expected ${Math.round(ours)} g chargeable. Compare against the measured parcel.`,
      });
    }
  }
  return { expected, invoiced: s.invoicedTotal, difference: expected === null ? null : round2(s.invoicedTotal - expected), flags };
}
