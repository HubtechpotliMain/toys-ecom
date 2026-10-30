/**
 * Normalized courier shipment status, ordering and per-provider mapping.
 *
 * Tracking events arrive late, twice and out of order. A shipment's current
 * status therefore only ever moves along the rank below (or into a terminal
 * state); every raw event is still stored, so history is never lost.
 */

export const COURIER_STATUSES = [
  'PENDING',
  'QUOTED',
  'BOOKING',
  'BOOKING_UNCERTAIN',
  'BOOKED',
  'LABEL_GENERATED',
  'PICKUP_SCHEDULED',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERY_FAILED',
  'NDR',
  'DELIVERED',
  'RTO_INITIATED',
  'RTO_IN_TRANSIT',
  'RTO_DELIVERED',
  'CANCELLED',
  'EXCEPTION',
] as const;
export type CourierStatus = (typeof COURIER_STATUSES)[number];

/** Higher = further along. NDR/failed sit below DELIVERED: a retry can still succeed. */
const RANK: Record<CourierStatus, number> = {
  PENDING: 0,
  QUOTED: 1,
  BOOKING: 2,
  BOOKING_UNCERTAIN: 2,
  BOOKED: 3,
  LABEL_GENERATED: 4,
  PICKUP_SCHEDULED: 5,
  PICKED_UP: 6,
  IN_TRANSIT: 7,
  OUT_FOR_DELIVERY: 8,
  DELIVERY_FAILED: 9,
  NDR: 9,
  DELIVERED: 20,
  RTO_INITIATED: 10,
  RTO_IN_TRANSIT: 11,
  RTO_DELIVERED: 21,
  CANCELLED: 30,
  EXCEPTION: 0,
};

const TERMINAL = new Set<CourierStatus>(['DELIVERED', 'RTO_DELIVERED', 'CANCELLED']);

export const isTerminalStatus = (s: CourierStatus) => TERMINAL.has(s);

/** Statuses in which a live booking exists at the courier. */
export const ACTIVE_BOOKING_STATUSES: CourierStatus[] = [
  'BOOKING',
  'BOOKING_UNCERTAIN',
  'BOOKED',
  'LABEL_GENERATED',
  'PICKUP_SCHEDULED',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'DELIVERY_FAILED',
  'NDR',
  'DELIVERED',
  'RTO_INITIATED',
  'RTO_IN_TRANSIT',
  'RTO_DELIVERED',
  'EXCEPTION',
];

/**
 * May `next` replace `current` as the shipment's status?
 *
 * Terminal states (DELIVERED, RTO_DELIVERED, CANCELLED) are final. EXCEPTION is
 * informational and never overrides a real status.
 */
export function canAdvanceStatus(current: CourierStatus, next: CourierStatus): boolean {
  if (current === next) return false;
  if (isTerminalStatus(current)) return false;
  if (next === 'EXCEPTION') return false;
  // RTO is a different leg: once it starts, forward-leg events (even later
  // timestamps from a slow feed) must not pull the status back.
  const rto = (s: CourierStatus) => s.startsWith('RTO_');
  if (rto(current) && !rto(next) && next !== 'CANCELLED') return false;
  return RANK[next] > RANK[current] || (next === 'CANCELLED');
}

/**
 * Amazon Shipping v2 tracking → normalized status.
 *
 * Only codes Amazon's documentation actually shows are mapped (eventCode:
 * ReadyForReceive, PickupDone, Delivered, Undeliverable, Rejected,
 * ReturnInitiated; summary.status e.g. "InTransit"). The full enum is not
 * published in the pages we could read, so anything else returns null and the
 * event is stored without moving the shipment — better to show a stale status
 * than an invented one.
 */
export function mapAmazonEvent(eventCode: string, shipmentType?: string | null): CourierStatus | null {
  const code = eventCode.replace(/[\s_-]/g, '').toLowerCase();
  const returns = (shipmentType ?? '').toUpperCase() === 'RETURNS';
  switch (code) {
    case 'readyforreceive':
      return 'BOOKED';
    case 'pickupdone':
      return 'PICKED_UP';
    case 'intransit':
    case 'arrivedatlocalfacility':
      return returns ? 'RTO_IN_TRANSIT' : 'IN_TRANSIT';
    case 'outfordelivery':
      return 'OUT_FOR_DELIVERY';
    case 'delivered':
      return returns ? 'RTO_DELIVERED' : 'DELIVERED';
    case 'undeliverable':
    case 'deliveryattempted':
      return returns ? 'RTO_IN_TRANSIT' : 'NDR';
    case 'rejected':
      return 'NDR';
    case 'returninitiated':
      return 'RTO_INITIATED';
    case 'cancelled':
    case 'canceled':
      return 'CANCELLED';
    default:
      return null;
  }
}

/** Amazon `summary.status` uses the same vocabulary as event codes. */
export const mapAmazonSummaryStatus = mapAmazonEvent;

/** Shiprocket free-text status → normalized. Mirrors the existing webhook mapper. */
export function mapShiprocketCourierStatus(raw: string): CourierStatus | null {
  const s = raw.toLowerCase();
  if (s.includes('rto') && s.includes('deliver')) return 'RTO_DELIVERED';
  if (s.includes('rto') && s.includes('transit')) return 'RTO_IN_TRANSIT';
  if (s.includes('rto')) return 'RTO_INITIATED';
  if (s.includes('delivered')) return 'DELIVERED';
  if (s.includes('out for delivery') || s.includes('out_for_delivery')) return 'OUT_FOR_DELIVERY';
  if (s.includes('picked up') || s.includes('picked_up')) return 'PICKED_UP';
  if (s.includes('pickup scheduled') || s.includes('pickup_scheduled')) return 'PICKUP_SCHEDULED';
  if (s.includes('in transit') || s.includes('in_transit') || s === 'shipped') return 'IN_TRANSIT';
  if (s.includes('ndr') || s.includes('undelivered') || s.includes('delivery failed')) return 'NDR';
  if (s.includes('cancel')) return 'CANCELLED';
  if (s.includes('label')) return 'LABEL_GENERATED';
  if (s.includes('awb') || s.includes('created')) return 'BOOKED';
  return null;
}

/** Order-level effect of a courier status; kept here so every provider drives the order the same way. */
export function orderEffectFor(status: CourierStatus): {
  orderStatus: string;
  fulfillmentStatus: 'shipped' | 'delivered' | 'returned' | 'unfulfilled';
  notify: string | null;
} | null {
  switch (status) {
    case 'PICKED_UP':
    case 'IN_TRANSIT':
      return { orderStatus: 'shipped', fulfillmentStatus: 'shipped', notify: 'Shipped' };
    case 'OUT_FOR_DELIVERY':
      return { orderStatus: 'out_for_delivery', fulfillmentStatus: 'shipped', notify: 'Out for delivery' };
    case 'DELIVERED':
      return { orderStatus: 'delivered', fulfillmentStatus: 'delivered', notify: 'Delivered' };
    case 'RTO_DELIVERED':
      return { orderStatus: 'partially_returned', fulfillmentStatus: 'returned', notify: null };
    case 'NDR':
    case 'RTO_INITIATED':
    case 'RTO_IN_TRANSIT':
      return { orderStatus: 'shipped', fulfillmentStatus: 'shipped', notify: null };
    default:
      return null;
  }
}
