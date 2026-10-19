/**
 * Display vocabulary for the Orders screens.
 *
 * Three facts are kept apart everywhere an order is shown — order status,
 * payment state and shipment status — because each answers a different
 * question and they call for different actions. The payment state, stage and
 * next action come from the API (order-fulfillment-policy.ts); this file only
 * decides how to say them. Nothing here decides eligibility.
 *
 * Colour contrast: every solid pill is white text on a 600–800 shade chosen to
 * clear 4.5:1 (WCAG AA) for 12px semibold text. Processing therefore uses
 * orange-700 rather than the brighter orange-500, which only reaches ~2.8:1.
 */

export type PillStyle =
  | 'green'
  | 'emerald'
  | 'orange'
  | 'magenta'
  | 'violet'
  | 'blue'
  | 'cyan'
  | 'red'
  | 'crimson'
  | 'amber-solid'
  | 'slate'
  | 'gray'
  | 'amber-soft'
  | 'teal-soft'
  | 'mint-soft'
  | 'red-soft'
  | 'indigo-soft'
  | 'purple-soft'
  | 'blue-soft'
  | 'cyan-soft'
  | 'green-soft';

/** Pill classes: solid = white text on a saturated fill; soft = tinted fill, dark text. */
export const PILL_CLASS: Record<PillStyle, string> = {
  green: 'border-transparent bg-green-700 text-white',
  emerald: 'border-transparent bg-emerald-800 text-white',
  orange: 'border-transparent bg-orange-700 text-white',
  magenta: 'border-transparent bg-fuchsia-700 text-white',
  violet: 'border-transparent bg-violet-600 text-white',
  blue: 'border-transparent bg-blue-600 text-white',
  cyan: 'border-transparent bg-cyan-700 text-white',
  red: 'border-transparent bg-red-600 text-white',
  crimson: 'border-transparent bg-red-800 text-white',
  'amber-solid': 'border-transparent bg-amber-700 text-white',
  slate: 'border-transparent bg-slate-700 text-white',
  gray: 'border-transparent bg-gray-600 text-white',
  'amber-soft': 'border-amber-300 bg-amber-100 text-amber-900',
  'teal-soft': 'border-teal-300 bg-teal-100 text-teal-900',
  'mint-soft': 'border-emerald-300 bg-emerald-100 text-emerald-900',
  'red-soft': 'border-red-300 bg-red-100 text-red-900',
  'indigo-soft': 'border-indigo-300 bg-indigo-100 text-indigo-900',
  'purple-soft': 'border-purple-300 bg-purple-100 text-purple-900',
  'blue-soft': 'border-blue-300 bg-blue-100 text-blue-900',
  'cyan-soft': 'border-cyan-300 bg-cyan-100 text-cyan-900',
  'green-soft': 'border-green-300 bg-green-100 text-green-900',
};

export interface StatusPresentation {
  label: string;
  style: PillStyle;
}

const ORDER_STATUS: Record<string, StatusPresentation> = {
  pending: { label: 'Pending', style: 'amber-soft' },
  confirmed: { label: 'Confirmed', style: 'green' },
  processing: { label: 'Processing', style: 'orange' },
  packed: { label: 'Packed', style: 'magenta' },
  ready_to_ship: { label: 'Ready to ship', style: 'violet' },
  shipped: { label: 'In transit', style: 'blue' },
  out_for_delivery: { label: 'Out for delivery', style: 'cyan' },
  delivered: { label: 'Delivered', style: 'emerald' },
  completed: { label: 'Completed', style: 'emerald' },
  on_hold: { label: 'On hold', style: 'slate' },
  cancelled: { label: 'Cancelled', style: 'red' },
  failed: { label: 'Payment failed', style: 'crimson' },
  refunded: { label: 'Refunded', style: 'gray' },
  partially_returned: { label: 'Partially returned', style: 'amber-solid' },
  partially_refunded: { label: 'Partially refunded', style: 'gray' },
};

const humanize = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export function presentOrderStatus(status: string | null | undefined): StatusPresentation {
  const key = String(status ?? '');
  return ORDER_STATUS[key] ?? { label: key ? humanize(key) : '—', style: 'gray' };
}

export type PaymentState =
  | 'paid'
  | 'payment_pending'
  | 'payment_authorized'
  | 'payment_failed'
  | 'verification_required'
  | 'refunded'
  | 'refund_pending'
  | 'cod_confirmed'
  | 'cod_confirmation_required'
  | 'cod_collected'
  | 'cod_collection_unrecorded';

export interface PaymentStatePresentation {
  method: 'Prepaid' | 'COD';
  /** e.g. "Paid", "Payment pending", "Not confirmed". */
  state: string;
  /** What the pill says: "Prepaid · Paid", "COD · Confirmed", "Payment failed". */
  label: string;
  style: PillStyle;
  /** Full sentence for screen readers and tooltips. */
  description: string;
}

const PAYMENT_STATE: Record<PaymentState, Omit<PaymentStatePresentation, 'method' | 'label'> & { method?: 'Prepaid' | 'COD' }> = {
  paid: { state: 'Paid', style: 'mint-soft', description: 'Prepaid — payment verified with the gateway.' },
  payment_pending: { state: 'Payment pending', style: 'amber-soft', description: 'Prepaid — the customer has not completed payment.' },
  payment_authorized: { state: 'Authorized', style: 'amber-soft', description: 'Prepaid — authorized at the gateway but not captured.' },
  payment_failed: { state: 'Payment failed', style: 'crimson', description: 'Prepaid — the payment failed.' },
  verification_required: {
    state: 'Needs verification',
    style: 'amber-soft',
    description: 'No verified gateway capture matches this order. Do not fulfil until reconciled.',
  },
  refunded: {
    state: 'Refunded',
    style: 'gray',
    description:
      'A refund was issued. The gateway accepted it; its settlement is not independently confirmed in this system.',
  },
  refund_pending: { state: 'Refund pending', style: 'amber-soft', description: 'A refund has been requested and has not settled yet.' },
  cod_confirmed: {
    method: 'COD',
    state: 'Confirmed',
    style: 'teal-soft',
    description: 'Cash on delivery — confirmed by the customer. Payment is expected on delivery, not yet received.',
  },
  cod_confirmation_required: {
    method: 'COD',
    state: 'Not confirmed',
    style: 'amber-soft',
    description: 'Cash on delivery — the customer has not confirmed this order.',
  },
  cod_collected: { method: 'COD', state: 'Collected', style: 'mint-soft', description: 'Cash on delivery — collection recorded.' },
  cod_collection_unrecorded: {
    method: 'COD',
    state: 'Collection pending',
    style: 'amber-soft',
    description: 'Delivered cash-on-delivery order; the remittance has not been recorded in the system yet.',
  },
};

export function presentPaymentState(
  paymentState: string | null | undefined,
  paymentMethod: string | null | undefined,
): PaymentStatePresentation {
  const isCod = String(paymentMethod ?? '').toLowerCase() === 'cod';
  const entry = PAYMENT_STATE[paymentState as PaymentState];
  if (!entry) {
    return { method: isCod ? 'COD' : 'Prepaid', state: 'Unknown', label: 'Payment unknown', style: 'gray', description: 'Payment state unavailable.' };
  }
  const method = entry.method ?? (isCod ? 'COD' : 'Prepaid');
  // The method prefix earns its space only for COD and for a settled prepaid order;
  // problem states read on their own ("Payment failed"), which keeps the pill short.
  const label = method === 'COD' || paymentState === 'paid' ? `${method} · ${entry.state}` : entry.state;
  return { method, state: entry.state, label, style: entry.style, description: entry.description };
}

const SHIPMENT_STATUS: Record<string, StatusPresentation> = {
  create_pending: { label: 'Booking…', style: 'amber-soft' },
  create_failed: { label: 'Booking failed', style: 'red' },
  pending: { label: 'Booked', style: 'indigo-soft' },
  created: { label: 'Booked', style: 'indigo-soft' },
  awb_assigned: { label: 'Courier assigned', style: 'indigo-soft' },
  pickup_scheduled: { label: 'Pickup scheduled', style: 'indigo-soft' },
  picked_up: { label: 'Picked up', style: 'blue-soft' },
  shipped: { label: 'In transit', style: 'blue-soft' },
  in_transit: { label: 'In transit', style: 'blue-soft' },
  out_for_delivery: { label: 'Out for delivery', style: 'cyan-soft' },
  delivered: { label: 'Delivered', style: 'green-soft' },
  ndr: { label: 'Delivery failed', style: 'red' },
  rto_initiated: { label: 'RTO initiated', style: 'amber-solid' },
  rto_in_transit: { label: 'RTO in transit', style: 'amber-solid' },
  rto_delivered: { label: 'RTO delivered', style: 'gray' },
  cancelled: { label: 'Cancelled', style: 'gray' },
};

export function presentShipmentStatus(status: string | null | undefined): StatusPresentation | null {
  if (!status) return null;
  return SHIPMENT_STATUS[status] ?? { label: humanize(status), style: 'gray' };
}

interface ShipmentFacts {
  status?: string | null;
  hasLabel?: boolean;
  created?: boolean;
}

/**
 * The shipment column: what the parcel is doing, kept separate from the order
 * status. A courier assignment, a label and a pickup are three different facts,
 * so a booked shipment with a generated label reads "Label created" rather than
 * "Courier assigned". Orders with no shipment yet describe the packing step.
 */
export function deriveShipmentStage(
  orderStatus: string,
  shipment: ShipmentFacts | null | undefined,
): StatusPresentation | null {
  if (orderStatus === 'cancelled' || orderStatus === 'failed' || orderStatus === 'pending') return null;
  if (shipment?.status) {
    if (shipment.status === 'awb_assigned' && shipment.hasLabel) return { label: 'Label created', style: 'purple-soft' };
    return presentShipmentStatus(shipment.status);
  }
  switch (orderStatus) {
    case 'confirmed':
      return { label: 'Not packed', style: 'amber-soft' };
    case 'processing':
      return { label: 'Packing', style: 'amber-soft' };
    case 'packed':
    case 'ready_to_ship':
      return { label: 'Ready to book', style: 'amber-soft' };
    case 'delivered':
    case 'completed':
      return { label: 'Delivered', style: 'green-soft' };
    default:
      return null;
  }
}

export const NEXT_ACTION_LABEL: Record<string, string> = {
  await_customer_payment: 'Awaiting payment',
  investigate_payment_failure: 'Resolve payment',
  verify_payment: 'Resolve payment',
  await_cod_confirmation: 'Awaiting COD confirmation',
  begin_processing: 'Begin processing',
  complete_packing: 'Continue packing',
  create_shipment: 'Book shipment',
  assign_courier: 'Assign courier',
  print_label: 'Print label',
  mark_shipped: 'Mark shipped',
  track_shipment: 'Track shipment',
  record_cod_collection: 'Record COD collection',
  review_return: 'Review return',
  none: 'View details',
};

/** Actions that need someone to do something now (vs. waiting on a customer or courier). */
export const ACTIONABLE = new Set([
  'investigate_payment_failure',
  'verify_payment',
  'begin_processing',
  'complete_packing',
  'create_shipment',
  'assign_courier',
  'print_label',
  'mark_shipped',
  'record_cod_collection',
  'review_return',
]);

/** Actions that mean something is wrong and must not be overlooked. */
export const EXCEPTION_ACTIONS = new Set(['investigate_payment_failure', 'verify_payment']);

export function presentNextAction(
  action: string | null | undefined,
  context?: { status?: string; shipmentStatus?: string | null },
): { label: string; actionable: boolean; exception: boolean } {
  const key = String(action ?? 'none');
  // The API's policy has no notion of a failed booking; the shipment row does.
  if (context?.shipmentStatus === 'create_failed') {
    return { label: 'Fix shipment', actionable: true, exception: true };
  }
  if (key === 'none' && context?.status === 'cancelled') {
    return { label: 'View cancellation', actionable: false, exception: false };
  }
  return {
    label: NEXT_ACTION_LABEL[key] ?? humanize(key),
    actionable: ACTIONABLE.has(key),
    exception: EXCEPTION_ACTIONS.has(key),
  };
}

/** A tab = a view plus an optional queue stage; the server decides membership. */
export interface OrderTab {
  key: string;
  label: string;
  view: string;
  stage?: string;
  /** Key into the overview `tabs` counts. */
  count: 'all' | 'queue' | 'to_process' | 'processing' | 'ready_to_ship' | 'in_transit' | 'delivered' | 'payment_issues' | 'cancelled' | 'returns_rto';
  tone: PillStyle;
}

export const ORDER_TABS: OrderTab[] = [
  { key: 'all', label: 'All', view: 'all', count: 'all', tone: 'gray' },
  { key: 'needs_action', label: 'Needs action', view: 'queue', count: 'queue', tone: 'amber-soft' },
  { key: 'confirmed', label: 'Confirmed', view: 'queue', stage: 'to_process', count: 'to_process', tone: 'green-soft' },
  { key: 'processing', label: 'Processing', view: 'queue', stage: 'processing', count: 'processing', tone: 'amber-soft' },
  { key: 'ready_to_ship', label: 'Ready to ship', view: 'queue', stage: 'ready_to_ship', count: 'ready_to_ship', tone: 'indigo-soft' },
  { key: 'in_transit', label: 'In transit', view: 'in_transit', count: 'in_transit', tone: 'blue-soft' },
  { key: 'delivered', label: 'Delivered', view: 'delivered', count: 'delivered', tone: 'green-soft' },
  { key: 'payment_issues', label: 'Payment issues', view: 'payment_issues', count: 'payment_issues', tone: 'red-soft' },
  { key: 'cancelled', label: 'Cancelled', view: 'cancelled', count: 'cancelled', tone: 'red-soft' },
  { key: 'returns_rto', label: 'Returns / RTO', view: 'returns_rto', count: 'returns_rto', tone: 'gray' },
];

export const EXTRA_VIEW_LABEL: Record<string, string> = {
  delivered_today: 'Delivered today',
  cod_to_collect: 'COD to collect',
};

export type ListView =
  | 'queue'
  | 'all'
  | 'payment_issues'
  | 'cancelled'
  | 'in_transit'
  | 'delivered'
  | 'returns_rto'
  | 'delivered_today'
  | 'cod_to_collect';

export function tabIsActive(tab: OrderTab, view: string, stage: string) {
  return tab.view === view && (tab.stage ?? '') === (view === 'queue' ? stage : '');
}
