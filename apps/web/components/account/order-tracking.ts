import type { CustomerShipmentEvent } from '@repo/types';

/**
 * Pure helpers for the customer's order tracking (order page, order list,
 * /track-order). No DOM, so they are tested directly.
 */

export interface TimelineEntry {
  id: string;
  /** An order status or a shipment status — only used to pick a tone. */
  status: string;
  label: string;
  notes: string | null;
  at: string;
}

/** Which customer step an order or shipment status belongs to, for de-duplication. */
const STEP_OF: Record<string, number> = {
  ready_to_ship: 1,
  BOOKED: 1,
  shipped: 2,
  PICKED_UP: 2,
  IN_TRANSIT: 2,
  out_for_delivery: 3,
  OUT_FOR_DELIVERY: 3,
  delivered: 4,
  DELIVERED: 4,
};
const SAME_MOMENT_MS = 5 * 60_000;

/** Shipment status → the order status whose tone it should borrow. */
export function toneStatus(status: string): string {
  switch (status) {
    case 'BOOKED':
      return 'ready_to_ship';
    case 'PICKED_UP':
    case 'IN_TRANSIT':
      return 'shipped';
    case 'OUT_FOR_DELIVERY':
      return 'out_for_delivery';
    case 'DELIVERED':
      return 'delivered';
    case 'NDR':
    case 'DELIVERY_FAILED':
      return 'failed';
    default:
      return status.startsWith('RTO_') ? 'rto' : status.toLowerCase();
  }
}

/**
 * Order history and shipment events in one list, newest first. When an order
 * row and a shipment event say the same thing at the same moment (an order
 * moved to "shipped" because the parcel was picked up), only the shipment
 * event — which has the partner's wording, location and message — is kept.
 */
export function mergeTimeline(
  history: Array<{ id: string; toStatus: string; notes: string | null; createdAt: string }>,
  shipmentEvents: CustomerShipmentEvent[] | null | undefined,
  orderLabel: (status: string) => string,
): TimelineEntry[] {
  const shipment: TimelineEntry[] = (shipmentEvents ?? []).map((e, i) => ({
    id: `shipment-${i}-${e.occurredAt}`,
    status: e.status,
    label: e.label,
    notes: [e.message, e.location ? `Location: ${e.location}` : null].filter(Boolean).join(' · ') || null,
    at: e.occurredAt,
  }));
  const duplicate = (h: { toStatus: string; createdAt: string }) => {
    const step = STEP_OF[h.toStatus];
    if (step === undefined) return false;
    const t = new Date(h.createdAt).getTime();
    return shipment.some((s) => STEP_OF[s.status] === step && Math.abs(new Date(s.at).getTime() - t) <= SAME_MOMENT_MS);
  };
  const orders: TimelineEntry[] = history
    .filter((h) => !duplicate(h))
    .map((h) => ({ id: h.id, status: h.toStatus, label: orderLabel(h.toStatus), notes: h.notes, at: h.createdAt }));
  return [...orders, ...shipment].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
}

/** Poll every 60 s while the parcel is moving; stop once nothing more can change. */
export function trackingRefetchInterval(tracking: { live: boolean } | null | undefined): number | false {
  return tracking?.live ? 60_000 : false;
}

/** wa.me link for the customer-care WhatsApp number, or null. */
export function whatsappHref(number: string | null | undefined, orderNumber: string): string | null {
  const digits = String(number ?? '').replace(/\D/g, '');
  if (digits.length < 10) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(`Hi, about my order ${orderNumber}`)}`;
}
