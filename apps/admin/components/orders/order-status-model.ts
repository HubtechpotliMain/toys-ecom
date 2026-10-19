/**
 * Display vocabulary for the Orders screens.
 *
 * Three facts are kept apart everywhere an order is shown — order status,
 * payment state and shipment status — because each answers a different
 * question and they call for different actions. The payment state, stage and
 * next action come from the API (order-fulfillment-policy.ts); this file only
 * decides how to say them. Nothing here decides eligibility.
 */

export type Tone =
  | 'blue'
  | 'indigo'
  | 'purple'
  | 'teal'
  | 'green'
  | 'amber'
  | 'red'
  | 'muted-red'
  | 'gray';

/** Tinted pill classes per tone. Text + background + border, AA contrast on white and dark. */
export const TONE_CLASS: Record<Tone, string> = {
  blue: 'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200',
  indigo: 'border-indigo-200 bg-indigo-50 text-indigo-800 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-200',
  purple: 'border-violet-200 bg-violet-50 text-violet-800 dark:border-violet-900 dark:bg-violet-950 dark:text-violet-200',
  teal: 'border-teal-200 bg-teal-50 text-teal-800 dark:border-teal-900 dark:bg-teal-950 dark:text-teal-200',
  green: 'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950 dark:text-emerald-200',
  amber: 'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-200',
  red: 'border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950 dark:text-red-200',
  'muted-red': 'border-rose-200 bg-rose-50/60 text-rose-700 dark:border-rose-900 dark:bg-rose-950/60 dark:text-rose-300',
  gray: 'border-black/[0.08] bg-muted text-muted-foreground dark:border-white/10',
};

export interface StatusPresentation {
  label: string;
  tone: Tone;
}

const ORDER_STATUS: Record<string, StatusPresentation> = {
  pending: { label: 'Pending', tone: 'amber' },
  confirmed: { label: 'Confirmed', tone: 'blue' },
  processing: { label: 'Processing', tone: 'purple' },
  packed: { label: 'Packed', tone: 'purple' },
  ready_to_ship: { label: 'Ready to ship', tone: 'indigo' },
  shipped: { label: 'Shipped', tone: 'teal' },
  out_for_delivery: { label: 'Out for delivery', tone: 'teal' },
  delivered: { label: 'Delivered', tone: 'green' },
  completed: { label: 'Completed', tone: 'green' },
  cancelled: { label: 'Cancelled', tone: 'muted-red' },
  failed: { label: 'Payment failed', tone: 'red' },
  refunded: { label: 'Refunded', tone: 'gray' },
  partially_returned: { label: 'Partially returned', tone: 'gray' },
  partially_refunded: { label: 'Partially refunded', tone: 'gray' },
};

const humanize = (s: string) => s.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase());

export function presentOrderStatus(status: string | null | undefined): StatusPresentation {
  const key = String(status ?? '');
  return ORDER_STATUS[key] ?? { label: key ? humanize(key) : '—', tone: 'gray' };
}

export type PaymentState =
  | 'paid'
  | 'payment_pending'
  | 'payment_authorized'
  | 'payment_failed'
  | 'verification_required'
  | 'refunded'
  | 'cod_confirmed'
  | 'cod_confirmation_required'
  | 'cod_collected'
  | 'cod_collection_unrecorded';

export interface PaymentStatePresentation {
  method: 'PREPAID' | 'COD';
  /** e.g. "PAID", "PAYMENT PENDING", "CONFIRMATION REQUIRED". */
  state: string;
  tone: Tone;
  /** Full sentence for screen readers and tooltips. */
  description: string;
}

const PAYMENT_STATE: Record<PaymentState, Omit<PaymentStatePresentation, 'method'> & { method?: 'PREPAID' | 'COD' }> = {
  paid: { state: 'PAID', tone: 'green', description: 'Prepaid — payment verified with the gateway.' },
  payment_pending: { state: 'PAYMENT PENDING', tone: 'amber', description: 'Prepaid — the customer has not completed payment.' },
  payment_authorized: { state: 'AUTHORIZED', tone: 'amber', description: 'Prepaid — authorized at the gateway but not captured.' },
  payment_failed: { state: 'PAYMENT FAILED', tone: 'red', description: 'Prepaid — the payment failed.' },
  verification_required: {
    state: 'VERIFICATION REQUIRED',
    tone: 'amber',
    description: 'No verified gateway capture matches this order. Do not fulfil until reconciled.',
  },
  refunded: { state: 'REFUNDED', tone: 'gray', description: 'The payment was refunded.' },
  cod_confirmed: { method: 'COD', state: 'CONFIRMED', tone: 'blue', description: 'Cash on delivery — confirmed by the customer; collect on delivery.' },
  cod_confirmation_required: {
    method: 'COD',
    state: 'CONFIRMATION REQUIRED',
    tone: 'amber',
    description: 'Cash on delivery — the customer has not confirmed this order.',
  },
  cod_collected: { method: 'COD', state: 'COLLECTED', tone: 'green', description: 'Cash on delivery — collection recorded.' },
  cod_collection_unrecorded: {
    method: 'COD',
    state: 'COLLECTION NOT RECORDED',
    tone: 'amber',
    description: 'Delivered cash-on-delivery order; the remittance has not been recorded in the system.',
  },
};

export function presentPaymentState(
  paymentState: string | null | undefined,
  paymentMethod: string | null | undefined,
): PaymentStatePresentation {
  const isCod = String(paymentMethod ?? '').toLowerCase() === 'cod';
  const entry = PAYMENT_STATE[paymentState as PaymentState];
  if (!entry) {
    return { method: isCod ? 'COD' : 'PREPAID', state: 'UNKNOWN', tone: 'gray', description: 'Payment state unavailable.' };
  }
  return { method: entry.method ?? (isCod ? 'COD' : 'PREPAID'), state: entry.state, tone: entry.tone, description: entry.description };
}

const SHIPMENT_STATUS: Record<string, StatusPresentation> = {
  create_pending: { label: 'Creating…', tone: 'amber' },
  create_failed: { label: 'Create failed', tone: 'red' },
  pending: { label: 'Created', tone: 'indigo' },
  created: { label: 'Created', tone: 'indigo' },
  awb_assigned: { label: 'AWB assigned', tone: 'indigo' },
  pickup_scheduled: { label: 'Pickup scheduled', tone: 'indigo' },
  picked_up: { label: 'Picked up', tone: 'teal' },
  shipped: { label: 'In transit', tone: 'teal' },
  in_transit: { label: 'In transit', tone: 'teal' },
  out_for_delivery: { label: 'Out for delivery', tone: 'teal' },
  delivered: { label: 'Delivered', tone: 'green' },
  ndr: { label: 'Delivery exception', tone: 'red' },
  rto_initiated: { label: 'RTO initiated', tone: 'red' },
  rto_in_transit: { label: 'RTO in transit', tone: 'red' },
  rto_delivered: { label: 'RTO delivered', tone: 'gray' },
  cancelled: { label: 'Cancelled', tone: 'muted-red' },
};

export function presentShipmentStatus(status: string | null | undefined): StatusPresentation | null {
  if (!status) return null;
  return SHIPMENT_STATUS[status] ?? { label: humanize(status), tone: 'gray' };
}

export const NEXT_ACTION_LABEL: Record<string, string> = {
  await_customer_payment: 'Awaiting customer payment',
  investigate_payment_failure: 'Investigate payment failure',
  verify_payment: 'Verify payment',
  await_cod_confirmation: 'Awaiting COD confirmation',
  begin_processing: 'Begin processing',
  complete_packing: 'Complete packing',
  create_shipment: 'Create shipment',
  assign_courier: 'Assign courier',
  print_label: 'Print shipping label',
  mark_shipped: 'Hand over & mark shipped',
  track_shipment: 'Track shipment',
  record_cod_collection: 'Record COD collection',
  review_return: 'Review return',
  none: 'No action needed',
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

export function presentNextAction(action: string | null | undefined): { label: string; actionable: boolean } {
  const key = String(action ?? 'none');
  return { label: NEXT_ACTION_LABEL[key] ?? humanize(key), actionable: ACTIONABLE.has(key) };
}

export const ORDER_VIEWS = [
  { value: 'queue', label: 'Fulfillment queue' },
  { value: 'all', label: 'All orders' },
  { value: 'payment_issues', label: 'Payment issues' },
  { value: 'cancelled', label: 'Cancelled' },
] as const;
export type ListView = 'queue' | 'all' | 'payment_issues' | 'cancelled' | 'in_transit' | 'delivered_today' | 'cod_to_collect';

export const EXTRA_VIEW_LABEL: Record<string, string> = {
  in_transit: 'In transit',
  delivered_today: 'Delivered today',
  cod_to_collect: 'COD to collect',
};

export const QUEUE_STAGES = [
  { value: '', label: 'All in queue' },
  { value: 'to_process', label: 'To process' },
  { value: 'processing', label: 'Processing' },
  { value: 'ready_to_ship', label: 'Ready to ship' },
] as const;
