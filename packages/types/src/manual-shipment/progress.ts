/**
 * The customer's five-step progress tracker, derived from the order status and
 * (when there is one) the live courier shipment status. One function so the
 * order page, the order list card, /track-order and the app agree.
 */

export const CUSTOMER_STEPS = ['ordered', 'packed', 'shipped', 'out_for_delivery', 'delivered'] as const;
export type CustomerStep = (typeof CUSTOMER_STEPS)[number];

export const CUSTOMER_STEP_LABELS: Readonly<Record<CustomerStep, string>> = {
  ordered: 'Ordered',
  packed: 'Packed',
  shipped: 'Shipped',
  out_for_delivery: 'Out for delivery',
  delivered: 'Delivered',
};

export type CustomerException = 'delivery_failed' | 'returning' | 'cancelled' | 'on_hold' | null;

export interface CustomerProgress {
  /** Index into CUSTOMER_STEPS of the step reached. */
  currentIndex: number;
  current: CustomerStep;
  exception: CustomerException;
  /** True once nothing more will happen on the forward path. */
  done: boolean;
}

const ORDER_STEP: Record<string, number> = {
  pending: 0,
  confirmed: 0,
  processing: 0,
  packed: 1,
  ready_to_ship: 1,
  shipped: 2,
  out_for_delivery: 3,
  delivered: 4,
  completed: 4,
  partially_returned: 4,
  partially_refunded: 4,
};

const SHIPMENT_STEP: Record<string, number> = {
  BOOKED: 1,
  LABEL_GENERATED: 1,
  PICKUP_SCHEDULED: 1,
  PICKED_UP: 2,
  IN_TRANSIT: 2,
  NDR: 3,
  DELIVERY_FAILED: 3,
  OUT_FOR_DELIVERY: 3,
  DELIVERED: 4,
};

export function customerProgress(input: {
  orderStatus: string;
  shipmentStatus?: string | null;
  onHold?: boolean;
}): CustomerProgress {
  const order = String(input.orderStatus ?? '').toLowerCase();
  const shipment = String(input.shipmentStatus ?? '').toUpperCase();
  const orderIdx = ORDER_STEP[order] ?? 0;
  const shipIdx = shipment && shipment !== 'CANCELLED' ? (SHIPMENT_STEP[shipment] ?? 0) : 0;
  // Never show less than the order already says, nor less than the parcel has reached.
  const currentIndex = Math.max(orderIdx, shipment.startsWith('RTO_') ? 2 : shipIdx);

  let exception: CustomerException = null;
  if (order === 'cancelled' || order === 'refunded' || order === 'failed') exception = 'cancelled';
  else if (shipment.startsWith('RTO_')) exception = 'returning';
  else if (shipment === 'NDR' || shipment === 'DELIVERY_FAILED') exception = 'delivery_failed';
  else if (input.onHold && currentIndex < 2) exception = 'on_hold';

  return {
    currentIndex,
    current: CUSTOMER_STEPS[currentIndex]!,
    exception,
    done: currentIndex === CUSTOMER_STEPS.length - 1 || exception === 'cancelled' || shipment === 'RTO_DELIVERED',
  };
}

/** "Tue, 2 Dec" in IST for a YYYY-MM-DD date; null for anything else. */
export function formatArrivalDate(isoDate: string | null | undefined): string | null {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null;
  const d = new Date(`${isoDate}T12:00:00+05:30`);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(d);
}
