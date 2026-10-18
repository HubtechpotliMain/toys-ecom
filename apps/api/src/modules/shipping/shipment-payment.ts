/**
 * Payment facts needed at shipment-creation time.
 *
 * Two small pure functions, kept out of the service so they can be proved by
 * unit tests without a database, a Shiprocket account or a live order. Neither
 * writes anything, and neither changes how any amount is calculated — they only
 * read columns the order already carries.
 */

/**
 * The stored `orders.payment_status` meaning "the money is ours".
 *
 * This schema uses `captured`, not `paid` (see OmsPaymentStatus in
 * order-engine/order-lifecycle.ts). `authorized` is money held by the gateway
 * but not yet taken, so it deliberately does NOT count.
 */
export const PAYMENT_STATUS_CAPTURED = 'captured';

/** The stored `orders.payment_method` value for cash on delivery. */
export const PAYMENT_METHOD_COD = 'cod';

export interface OrderPaymentColumns {
  paymentMethod?: string | null;
  paymentStatus?: string | null;
}

/**
 * True when the order is cash-on-delivery.
 *
 * `orders.payment_method` defaults to 'online', so anything that is not
 * explicitly COD is treated as prepaid — the safe direction, because the
 * consequence of mislabelling is a *stricter* payment check, never a looser one.
 */
export function isCodOrder(order: OrderPaymentColumns): boolean {
  return String(order.paymentMethod ?? '').trim().toLowerCase() === PAYMENT_METHOD_COD;
}

/**
 * Why this order's payment forbids shipping, or null when it does not.
 *
 * The business rule, and the reason this is not a single equality check:
 *
 *   - PREPAID — the goods are paid for before they leave. Anything other than
 *     `captured` (pending, authorized, failed, refunded) blocks the shipment.
 *   - COD     — unpaid is the *expected* state until the courier collects.
 *     Gating COD on payment status would block every COD order in the business
 *     from ever shipping, so COD is deliberately never blocked here.
 *
 * Order-level states (cancelled, refunded, failed) are NOT checked here: the
 * caller's existing status allowlist already rejects them, and duplicating that
 * rule in two places is how the two copies drift apart.
 */
export function paymentBlockReason(
  order: OrderPaymentColumns,
): { code: 'PAYMENT_NOT_CAPTURED'; message: string } | null {
  if (isCodOrder(order)) return null;

  const status = String(order.paymentStatus ?? '').trim().toLowerCase();
  if (status === PAYMENT_STATUS_CAPTURED) return null;

  const detail =
    status === 'failed'
      ? 'the payment failed'
      : status === 'refunded'
        ? 'the payment was refunded'
        : status === 'authorized'
          ? 'the payment is authorized but not yet captured'
          : 'the payment has not completed';

  return {
    code: 'PAYMENT_NOT_CAPTURED',
    message: `Payment is not completed — ${detail}. This prepaid order cannot be shipped yet. Capture the payment, or convert the order to cash on delivery, and retry.`,
  };
}

export interface OrderMoneyColumns {
  subtotal?: string | number | null;
  shippingAmount?: string | number | null;
  discountAmount?: string | number | null;
  codFee?: string | number | null;
  totalAmount?: string | number | null;
}

export interface ShiprocketCharges {
  subTotal: number;
  shippingCharges: number;
  totalDiscount: number;
  /** The COD handling fee, sent as Shiprocket's `transaction_charges`. */
  transactionCharges: number;
  /** Charges in the order total that no other column accounts for. */
  giftwrapCharges: number;
  /** What Shiprocket will derive from the four fields above. */
  derivedTotal: number;
  /** True when `derivedTotal` equals the stored order total exactly. */
  reconciled: boolean;
}

function money(value: string | number | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

/** Rounds to paise, so float noise never reads as a reconciliation failure. */
function toPaise(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * The money fields for the Shiprocket payload, reconciled against the stored
 * order total.
 *
 * Shiprocket has no "amount to collect" field on /orders/create/adhoc. For a COD
 * shipment it derives what the courier collects from
 * `sub_total + shipping_charges + giftwrap_charges − total_discount`.
 *
 * The order row stores `subtotal`, `shipping_amount` and `discount_amount`, but
 * the gift-wrap fee is folded into `total_amount` and into no column of its own
 * (checkout.service.ts drops `totals.giftWrap` when it inserts the order). Sending
 * only the three stored columns therefore under-declares a gift-wrapped COD order,
 * and the courier collects less than the customer owes.
 *
 * The residual between the stored total and the three stored components is, by
 * construction, exactly that unaccounted charge, so it is sent as
 * `giftwrap_charges` — a real field on this endpoint. Nothing is recalculated:
 * `total_amount` remains the authority and the customer-facing total is untouched.
 *
 * A negative residual cannot be a charge, so it is never sent; `reconciled: false`
 * lets the caller log it instead of silently distorting the parcel's value.
 */
export function resolveShiprocketCharges(order: OrderMoneyColumns): ShiprocketCharges {
  const subTotal = money(order.subtotal);
  const shippingCharges = money(order.shippingAmount);
  const totalDiscount = money(order.discountAmount);
  const transactionCharges = money(order.codFee);
  const total = money(order.totalAmount);

  // The COD fee has its own column and its own Shiprocket field, so only what
  // is still unaccounted for after it is treated as gift wrap.
  const residual = toPaise(total - (subTotal + shippingCharges + transactionCharges - totalDiscount));
  const giftwrapCharges = residual > 0 ? residual : 0;
  const derivedTotal = toPaise(subTotal + shippingCharges + transactionCharges + giftwrapCharges - totalDiscount);

  return {
    subTotal,
    shippingCharges,
    totalDiscount,
    transactionCharges,
    giftwrapCharges,
    derivedTotal,
    reconciled: derivedTotal === total,
  };
}
