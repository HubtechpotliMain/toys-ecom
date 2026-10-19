/**
 * The one definition of "may this order be fulfilled?".
 *
 * Order status, payment status and payment method are three separate facts,
 * and none of them alone answers the question:
 *
 *   - `status = confirmed` does not mean paid. An admin could move an unpaid
 *     prepaid order from `pending` to `confirmed` through the status endpoint
 *     (production holds four such orders), and a COD order is confirmed while
 *     its money is still with the customer.
 *   - `payment_status = captured` is a column anyone with a write path can set.
 *     The proof is a gateway transaction, verified server-side (signed webhook
 *     or Cashfree order lookup) for this order's amount and currency.
 *   - `payment_method = cod` says how the customer intends to pay, not that
 *     they confirmed the order.
 *
 * So eligibility is derived from evidence:
 *
 *   PREPAID  payment_status = captured AND a transaction row for this order is
 *            `captured` with the same currency and an amount within ₹0.50 of the
 *            order total (the same tolerance PaymentsService.amountMismatch
 *            applies before it confirms anything).
 *   COD      payment_method = cod AND the order reached `confirmed` through a
 *            non-admin actor — CheckoutService.confirmCodOrder (actor
 *            `customer`) is the only path that does that for COD. An admin
 *            status change never counts as COD confirmation.
 *
 * The evidence is computed in SQL (see orders.repository.ts, which imports the
 * same constants) and passed in here, so list views, counts, the detail page,
 * admin transitions, packing and shipment creation all apply one rule.
 * Nothing here is cached: every write path re-reads the evidence first.
 */

export interface FulfillmentOrderFacts {
  status: string;
  paymentStatus: string;
  paymentMethod?: string | null;
  fulfillmentStatus?: string | null;
}

export interface PaymentEvidence {
  /** A verified gateway capture exists for this order's amount and currency. */
  verifiedCapture: boolean;
  /** The order was confirmed by the customer's COD confirmation, not by an admin. */
  codConfirmed: boolean;
  /** A refund has been requested and not yet settled. */
  refundPending?: boolean;
}

/** Statuses that make up the operational queue: confirmed but not yet shipped. */
export const QUEUE_STATUSES = ['confirmed', 'processing', 'packed', 'ready_to_ship'] as const;
export const IN_TRANSIT_STATUSES = ['shipped', 'out_for_delivery'] as const;
export const DELIVERED_STATUSES = ['delivered', 'completed'] as const;
export const POST_DELIVERY_STATUSES = ['partially_returned', 'partially_refunded'] as const;
export const CANCELLED_VIEW_STATUSES = ['cancelled', 'refunded'] as const;
/** Orders that no payment or fulfillment action applies to any more. */
export const CLOSED_STATUSES = ['cancelled', 'refunded'] as const;

/** Matches PaymentsService.amountMismatch — the tolerance used before confirming. */
export const CAPTURE_AMOUNT_TOLERANCE = 0.5;

/**
 * Status targets an admin may set by hand.
 *
 * Everything else has its own guarded workflow and must not be reachable from a
 * generic status call: packed needs the packing checks, ready_to_ship needs a
 * courier assignment, shipped needs an AWB, cancelled/refunded move money.
 * Courier assignment is not pickup, a label is not dispatch and a booking is not
 * delivery — so only the two exception overrides below, plus starting work,
 * remain.
 */
export const ADMIN_MANUAL_TARGETS = ['processing', 'delivered', 'completed'] as const;

/** Hand-set delivery states: allowed only as audited exceptions, with a reason. */
export const MANUAL_OVERRIDE_TARGETS = ['delivered', 'completed'] as const;
export const OVERRIDE_REASON_MIN = 10;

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

export type FulfillmentStage =
  | 'awaiting_payment'
  | 'payment_issue'
  | 'to_process'
  | 'processing'
  | 'ready_to_ship'
  | 'in_transit'
  | 'delivered'
  | 'returns'
  | 'cancelled'
  | 'refunded';

export type NextAction =
  | 'await_customer_payment'
  | 'investigate_payment_failure'
  | 'verify_payment'
  | 'await_cod_confirmation'
  | 'begin_processing'
  | 'complete_packing'
  | 'create_shipment'
  | 'assign_courier'
  | 'print_label'
  | 'mark_shipped'
  | 'track_shipment'
  | 'record_cod_collection'
  | 'review_return'
  | 'none';

export interface ShipmentFacts {
  shiprocketShipmentId?: string | null;
  awbCode?: string | null;
  labelUrl?: string | null;
}

export interface FulfillmentAssessment {
  paymentState: PaymentState;
  /** True when payment/COD confirmation permits fulfillment work at all. */
  paymentSettled: boolean;
  /** True when the order belongs in the fulfillment queue right now. */
  eligible: boolean;
  stage: FulfillmentStage;
  nextAction: NextAction;
  /** Why the order is not eligible, when it is not. */
  blocker: { code: string; message: string } | null;
}

const lower = (v: string | null | undefined) => String(v ?? '').trim().toLowerCase();
const isIn = (list: readonly string[], v: string) => list.includes(v);

export function isCod(order: Pick<FulfillmentOrderFacts, 'paymentMethod'>): boolean {
  return lower(order.paymentMethod) === 'cod';
}

/** True when the money side permits fulfillment work (ignores order status). */
export function isPaymentSettled(order: FulfillmentOrderFacts, evidence: PaymentEvidence): boolean {
  if (isCod(order)) return evidence.codConfirmed;
  return lower(order.paymentStatus) === 'captured' && evidence.verifiedCapture;
}

/** The payment fact to show an operator — always derived, never stored. */
export function derivePaymentState(order: FulfillmentOrderFacts, evidence: PaymentEvidence): PaymentState {
  const status = lower(order.status);
  const payment = lower(order.paymentStatus);

  if (payment === 'refunded') return 'refunded';
  if (evidence.refundPending) return 'refund_pending';

  if (isCod(order)) {
    if (payment === 'captured') return 'cod_collected';
    if (!evidence.codConfirmed) return 'cod_confirmation_required';
    // Delivered COD whose remittance was never recorded: the courier has the
    // cash, the system does not. Shown as such — never as "collected".
    if (isIn(DELIVERED_STATUSES, status)) return 'cod_collection_unrecorded';
    return 'cod_confirmed';
  }

  if (payment === 'captured') return evidence.verifiedCapture ? 'paid' : 'verification_required';
  if (payment === 'failed' || status === 'failed') return 'payment_failed';
  if (payment === 'authorized') return 'payment_authorized';
  // Pending payment on an order that moved past `pending` means something
  // advanced it without a capture — that needs a human, not patience.
  if (status !== 'pending' && !isIn(CLOSED_STATUSES, status)) return 'verification_required';
  return 'payment_pending';
}

function shipmentNextAction(shipment: ShipmentFacts | null | undefined): NextAction {
  if (!shipment?.shiprocketShipmentId) return 'create_shipment';
  if (!shipment.awbCode) return 'assign_courier';
  if (!shipment.labelUrl) return 'print_label';
  return 'mark_shipped';
}

export function assessFulfillment(
  order: FulfillmentOrderFacts,
  evidence: PaymentEvidence,
  shipment?: ShipmentFacts | null,
): FulfillmentAssessment {
  const status = lower(order.status);
  const paymentState = derivePaymentState(order, evidence);
  const paymentSettled = isPaymentSettled(order, evidence);

  const result = (
    stage: FulfillmentStage,
    nextAction: NextAction,
    blocker: FulfillmentAssessment['blocker'] = null,
  ): FulfillmentAssessment => ({
    paymentState,
    paymentSettled,
    eligible: blocker === null && isIn(QUEUE_STATUSES, status),
    stage,
    nextAction,
    blocker,
  });

  if (status === 'cancelled') {
    return result('cancelled', 'none', { code: 'ORDER_CANCELLED', message: 'The order is cancelled.' });
  }
  if (status === 'refunded') {
    return result('refunded', 'none', { code: 'ORDER_REFUNDED', message: 'The order has been refunded.' });
  }
  if (isIn(POST_DELIVERY_STATUSES, status)) {
    return result('returns', 'review_return', { code: 'ORDER_IN_RETURNS', message: 'The order is in the returns workflow.' });
  }

  if (!paymentSettled) {
    const blocker = paymentBlocker(paymentState);
    const stage: FulfillmentStage = paymentState === 'payment_pending' ? 'awaiting_payment' : 'payment_issue';
    const next: NextAction =
      paymentState === 'payment_pending'
        ? 'await_customer_payment'
        : paymentState === 'payment_failed'
          ? 'investigate_payment_failure'
          : paymentState === 'cod_confirmation_required'
            ? 'await_cod_confirmation'
            : 'verify_payment';
    return result(stage, next, blocker);
  }

  if (status === 'pending' || status === 'failed') {
    // Settled evidence on an unconfirmed order (should not happen) — treat as
    // something to verify rather than something to ship.
    return result('payment_issue', 'verify_payment', {
      code: 'ORDER_NOT_CONFIRMED',
      message: 'The order has not been confirmed.',
    });
  }

  if (isIn(IN_TRANSIT_STATUSES, status)) return result('in_transit', 'track_shipment');
  if (isIn(DELIVERED_STATUSES, status)) {
    return result('delivered', paymentState === 'cod_collection_unrecorded' ? 'record_cod_collection' : 'none');
  }
  if (status === 'confirmed') return result('to_process', 'begin_processing');
  if (status === 'processing') return result('processing', 'complete_packing');
  if (status === 'packed') return result('processing', shipmentNextAction(shipment));
  if (status === 'ready_to_ship') return result('ready_to_ship', shipmentNextAction(shipment));

  return result('payment_issue', 'verify_payment', {
    code: 'UNKNOWN_STATUS',
    message: `Unrecognised order status "${order.status}".`,
  });
}

function paymentBlocker(state: PaymentState): { code: string; message: string } {
  switch (state) {
    case 'payment_pending':
      return { code: 'PAYMENT_PENDING', message: 'The customer has not completed the prepaid payment.' };
    case 'payment_authorized':
      return { code: 'PAYMENT_NOT_CAPTURED', message: 'The payment is authorized but not captured.' };
    case 'payment_failed':
      return { code: 'PAYMENT_FAILED', message: 'The prepaid payment failed.' };
    case 'cod_confirmation_required':
      return {
        code: 'COD_NOT_CONFIRMED',
        message: 'The customer has not confirmed this cash-on-delivery order.',
      };
    case 'refunded':
      return { code: 'PAYMENT_REFUNDED', message: 'The payment was refunded.' };
    case 'refund_pending':
      return { code: 'REFUND_PENDING', message: 'A refund is pending for this order.' };
    default:
      return {
        code: 'PAYMENT_UNVERIFIED',
        message:
          'No verified gateway capture matches this order’s amount and currency. Reconcile the payment with Cashfree before fulfilling.',
      };
  }
}

/**
 * Why an admin may not hand-set `to` on this order, or null when they may.
 *
 * The status endpoint used to accept any lifecycle-legal target, which let an
 * admin confirm an unpaid order (pending → confirmed) or mark it refunded with
 * no money returned (confirmed → refunded). Confirmation, cancellation, refunds
 * and payment-failure all have their own guarded workflows; this endpoint only
 * moves an already-settled order along the fulfillment path.
 */
export function adminTransitionBlocker(
  order: FulfillmentOrderFacts,
  evidence: PaymentEvidence,
  to: string,
  canTransition: (from: string, to: string) => boolean,
): { code: string; message: string } | null {
  const target = lower(to);
  if (target === lower(order.status)) {
    return { code: 'NO_CHANGE', message: `The order is already "${order.status}".` };
  }
  if (!isIn(ADMIN_MANUAL_TARGETS, target)) {
    const workflow =
      target === 'confirmed'
        ? 'Orders are confirmed only by a verified payment or the customer’s COD confirmation.'
        : target === 'cancelled'
          ? 'Use “Cancel order”, which also refunds a captured payment and restocks inventory.'
          : target === 'refunded' || target === 'partially_refunded'
            ? 'Use the refund workflow, which issues the money back through the gateway.'
            : target === 'packed'
              ? 'Complete packing from the fulfillment steps, which checks items and the measured package.'
              : target === 'ready_to_ship'
                ? 'It is set when a courier is assigned to a booked shipment.'
                : target === 'shipped' || target === 'out_for_delivery'
                  ? 'It follows the courier’s tracking events, or “Mark shipped” once an AWB exists.'
                  : 'This status is set by the system only.';
    return { code: 'TRANSITION_NOT_MANUAL', message: `Cannot set "${to}" by hand. ${workflow}` };
  }
  if (!canTransition(lower(order.status), target)) {
    return {
      code: 'INVALID_TRANSITION',
      message: `Cannot move an order from "${order.status}" to "${to}".`,
    };
  }
  if (!isPaymentSettled(order, evidence)) {
    const blocker = paymentBlocker(derivePaymentState(order, evidence));
    return { code: blocker.code, message: `${blocker.message} Fulfillment is blocked.` };
  }
  return null;
}

/** Statuses in which a COD order's cash has been handed to the customer's courier. */
export const COD_COLLECTABLE_STATUSES = DELIVERED_STATUSES;

/**
 * Why COD collection may not be recorded on this order, or null when it may.
 *
 * Recording collection is the one way a COD order's money becomes "received"
 * (`payment_status = captured`). It is allowed only after delivery, only on a
 * COD order the customer confirmed, only once, and only for the full order
 * total — partial or mismatched collections are a dispute to investigate, not
 * something to paper over by recording a number.
 */
export function codCollectionBlocker(
  order: FulfillmentOrderFacts & { totalAmount?: string | number | null },
  evidence: PaymentEvidence,
  amount?: number,
): { code: string; message: string } | null {
  if (!isCod(order)) return { code: 'NOT_COD', message: 'This is a prepaid order; its payment comes from the gateway.' };
  if (lower(order.paymentStatus) === 'captured') {
    return { code: 'COD_ALREADY_COLLECTED', message: 'COD collection is already recorded for this order.' };
  }
  if (lower(order.paymentStatus) === 'refunded') {
    return { code: 'PAYMENT_REFUNDED', message: 'The order has been refunded.' };
  }
  if (!evidence.codConfirmed) {
    return { code: 'COD_NOT_CONFIRMED', message: 'The customer never confirmed this COD order.' };
  }
  if (!isIn(COD_COLLECTABLE_STATUSES, lower(order.status))) {
    return {
      code: 'COD_NOT_DELIVERED',
      message: `Collection can be recorded only after delivery (order is "${order.status}").`,
    };
  }
  if (amount !== undefined) {
    const total = Number(order.totalAmount ?? NaN);
    if (!Number.isFinite(amount) || !Number.isFinite(total) || Math.round(amount * 100) !== Math.round(total * 100)) {
      return {
        code: 'COD_AMOUNT_MISMATCH',
        message: `The collected amount must equal the order total of ₹${Number.isFinite(total) ? total.toFixed(2) : '?'}. Investigate a short or excess collection with the courier instead of recording it.`,
      };
    }
  }
  return null;
}

/** The manual targets an admin may pick for this order right now. */
export function allowedAdminTransitions(
  order: FulfillmentOrderFacts,
  evidence: PaymentEvidence,
  allowedByLifecycle: readonly string[],
  canTransition: (from: string, to: string) => boolean,
): string[] {
  return allowedByLifecycle.filter((to) => adminTransitionBlocker(order, evidence, to, canTransition) === null);
}
