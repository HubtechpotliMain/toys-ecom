import type { ShipmentInput, ShippingRate } from './provider.types';

/**
 * Pure rate-comparison rules: eligibility, sorting and savings.
 * No I/O so every rule is unit-testable and the admin can trust the ordering.
 */

export type RateSort = 'cheapest' | 'fastest' | 'provider' | 'delivery';

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Every reason a rate cannot be booked for this shipment. Empty = bookable. */
export function eligibilityReasons(
  rate: ShippingRate,
  input: Pick<ShipmentInput, 'isCod' | 'codAmount'>,
  now: Date = new Date(),
): string[] {
  const reasons = [...rate.ineligibleReasons];
  if (!rate.serviceable) reasons.push('Destination or pickup PIN code is not serviceable.');
  if (input.isCod && rate.codSupported === false) reasons.push('This service does not support Cash on Delivery.');
  if (!input.isCod && rate.prepaidSupported === false) reasons.push('This service does not support prepaid shipments.');
  if (rate.expiresAt && new Date(rate.expiresAt).getTime() <= now.getTime()) {
    reasons.push('This quote has expired — fetch rates again.');
  }
  if (!Number.isFinite(rate.totalCharge) || rate.totalCharge <= 0) reasons.push('The courier returned no usable price.');
  return reasons;
}

/** Marks each rate with its blocking reasons; never drops one — greyed options still inform. */
export function applyEligibility(
  rates: ShippingRate[],
  input: Pick<ShipmentInput, 'isCod' | 'codAmount'>,
  now: Date = new Date(),
): ShippingRate[] {
  return rates.map((r) => ({ ...r, ineligibleReasons: [...new Set(eligibilityReasons(r, input, now))] }));
}

const isBookable = (r: ShippingRate) => r.ineligibleReasons.length === 0;

function deliveryKey(r: ShippingRate): number {
  if (r.estimatedDeliveryDate) {
    const t = Date.parse(r.estimatedDeliveryDate);
    if (Number.isFinite(t)) return t;
  }
  if (r.deliveryDays !== null && Number.isFinite(r.deliveryDays)) {
    return Date.now() + r.deliveryDays * 86_400_000;
  }
  return Number.POSITIVE_INFINITY;
}

/** Bookable options first, then the sort key, then price as the tiebreak. */
export function sortRates(rates: ShippingRate[], by: RateSort): ShippingRate[] {
  const cmp: Record<RateSort, (a: ShippingRate, b: ShippingRate) => number> = {
    cheapest: (a, b) => a.totalCharge - b.totalCharge,
    fastest: (a, b) => deliveryKey(a) - deliveryKey(b) || a.totalCharge - b.totalCharge,
    delivery: (a, b) => deliveryKey(a) - deliveryKey(b) || a.totalCharge - b.totalCharge,
    provider: (a, b) => a.providerName.localeCompare(b.providerName) || a.totalCharge - b.totalCharge,
  };
  return [...rates].sort((a, b) => Number(isBookable(b)) - Number(isBookable(a)) || cmp[by](a, b));
}

export interface RateSavings {
  /** Cheapest bookable option, for the "Cheapest" badge. */
  cheapestQuoteId: string | null;
  fastestQuoteId: string | null;
  /** quoteId → how much cheaper it is than each *other* bookable option. */
  byQuote: Record<string, { vsNextCheapest: number | null; vsMostExpensive: number | null; vsCheapest: number }>;
}

/**
 * Estimated saving of each bookable option against the others for THIS order and
 * parcel. These are quote-vs-quote estimates, never realised savings: the real
 * figure is only known when the courier invoices (see reconciliation).
 */
export function computeSavings(rates: ShippingRate[]): RateSavings {
  const ok = rates.filter(isBookable);
  const byPrice = [...ok].sort((a, b) => a.totalCharge - b.totalCharge);
  const byQuote: RateSavings['byQuote'] = {};
  const cheapest = byPrice[0];
  const dearest = byPrice[byPrice.length - 1];
  byPrice.forEach((r, i) => {
    const next = byPrice[i + 1];
    byQuote[r.quoteId] = {
      vsNextCheapest: next ? round2(next.totalCharge - r.totalCharge) : null,
      vsMostExpensive: dearest ? round2(dearest.totalCharge - r.totalCharge) : null,
      vsCheapest: cheapest ? round2(r.totalCharge - cheapest.totalCharge) : 0,
    };
  });
  const fastest = [...ok].sort((a, b) => deliveryKey(a) - deliveryKey(b))[0];
  return {
    cheapestQuoteId: cheapest?.quoteId ?? null,
    fastestQuoteId: fastest && deliveryKey(fastest) !== Number.POSITIVE_INFINITY ? fastest.quoteId : null,
    byQuote,
  };
}

/**
 * COD amount the courier must collect. Zero unless the order is genuinely COD
 * and still unpaid. `total_amount` already includes the COD handling fee
 * (orders.cod_fee), which the courier does collect — the same figure the
 * Shiprocket path reconciles to. A COD order whose payment is already captured
 * has nothing left to collect, so it ships as zero rather than double-charging.
 */
export function resolveCodAmount(order: {
  paymentMethod: string | null;
  paymentStatus?: string | null;
  totalAmount: string | number;
}): { isCod: boolean; codAmount: number } {
  const isCod = String(order.paymentMethod ?? '').trim().toLowerCase() === 'cod';
  if (!isCod) return { isCod: false, codAmount: 0 };
  if (String(order.paymentStatus ?? '').toLowerCase() === 'captured') return { isCod: true, codAmount: 0 };
  const total = Number(order.totalAmount);
  return { isCod: true, codAmount: Number.isFinite(total) && total > 0 ? round2(total) : 0 };
}

/**
 * Picks the label format to ask for from what the chosen rate supports.
 * PDF first (prints anywhere), then PNG, then ZPL (needs a Zebra printer).
 */
export function pickDocumentFormat(supported: Array<'PDF' | 'PNG' | 'ZPL'>, preferred?: 'PDF' | 'PNG' | 'ZPL'): 'PDF' | 'PNG' | 'ZPL' | null {
  if (preferred && supported.includes(preferred)) return preferred;
  for (const f of ['PDF', 'PNG', 'ZPL'] as const) if (supported.includes(f)) return f;
  return null;
}
