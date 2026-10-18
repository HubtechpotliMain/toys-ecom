/**
 * Parses the raw `free_shipping_threshold` public setting. Mirrors the API's
 * resolveFreeShippingThreshold, except that an unreadable value yields null
 * (no claim) instead of a default: the storefront must not assert a policy it
 * could not read.
 *
 * Lives outside the 'use client' DeliveryPolicyContext module on purpose: a
 * server component that imports a plain function from a client module gets a
 * client reference, not the function, and calling it throws.
 */
export function parseFreeDeliveryThreshold(raw: unknown): number | null {
  if (typeof raw !== 'string' || raw.trim() === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
