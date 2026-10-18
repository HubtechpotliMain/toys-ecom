/**
 * Customer delivery and payment-handling charges — the one authoritative copy.
 *
 * Cart preview, checkout validation, order creation, COD confirmation and the
 * payment-session boundary all derive their numbers from this file, so the
 * storefront, the gateway amount, the invoice and the courier's COD collection
 * can never disagree about what a shopper owes.
 *
 * Policy (approved 2026-10-18):
 *   merchandise subtotal <  ₹300 → ₹49 delivery
 *   merchandise subtotal >= ₹300 → free delivery
 *   cash on delivery            → +₹10 handling fee; prepaid orders never pay it
 *
 * The threshold is also an admin setting (`free_shipping_threshold`); the
 * constant below is only the fallback when that setting is absent or invalid.
 */
export const DEFAULT_FREE_SHIPPING_THRESHOLD = 300;
export const STANDARD_SHIPPING_FEE = 49;
export const COD_HANDLING_FEE = 10;

export type ChargePaymentMethod = 'online' | 'cod';

/**
 * The free-delivery threshold from the raw `free_shipping_threshold` setting.
 * A missing row (null), a cleared field ('') or junk all fall back to the
 * default — `Number(null)` and `Number('')` are 0, which would otherwise mean
 * free delivery on every order.
 */
export function resolveFreeShippingThreshold(raw: unknown): number {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : DEFAULT_FREE_SHIPPING_THRESHOLD;
  if (typeof raw !== 'string' || raw.trim() === '') return DEFAULT_FREE_SHIPPING_THRESHOLD;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : DEFAULT_FREE_SHIPPING_THRESHOLD;
}

/**
 * Server-side shipping. Merchandise subtotal only (selling price × quantity,
 * before coupons) — a coupon must not push a qualifying order back onto paid
 * delivery.
 *
 * value < threshold → ₹49
 * value >= threshold → ₹0
 */
export function resolveStandardShipping(
  merchandiseSubtotal: number,
  threshold = DEFAULT_FREE_SHIPPING_THRESHOLD,
): number {
  const subtotal = Number.isFinite(merchandiseSubtotal) ? merchandiseSubtotal : 0;
  const limit = Number.isFinite(threshold) && threshold >= 0 ? threshold : DEFAULT_FREE_SHIPPING_THRESHOLD;
  return subtotal < limit ? STANDARD_SHIPPING_FEE : 0;
}

/** COD handling fee for a payment method. Anything that is not COD pays nothing. */
export function resolveCodFee(paymentMethod: string | null | undefined): number {
  return paymentMethod === 'cod' ? COD_HANDLING_FEE : 0;
}
