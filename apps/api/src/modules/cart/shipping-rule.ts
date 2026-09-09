/** Merchandise threshold for the standard storefront shipping rule. */
export const DEFAULT_FREE_SHIPPING_THRESHOLD = 200;
export const STANDARD_SHIPPING_FEE = 49;

/**
 * Server-side shipping. Merchandise subtotal only — coupons must not
 * push a qualifying order back onto paid shipping.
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
