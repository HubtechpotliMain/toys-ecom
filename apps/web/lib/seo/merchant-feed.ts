/**
 * Price fields. When the catalogue holds an MRP above the selling price the
 * page shows the MRP struck through, so the feed says the same thing the way
 * Merchant Center expects it: `price` is the MRP and `sale_price` is what the
 * shopper pays. Otherwise `price` alone is the selling price.
 */
export function feedPrices(pricing: { sellingPrice?: string | number | null; mrp?: string | number | null; compareAtPrice?: string | number | null } | null | undefined): { price: string; salePrice: string | null } | null {
  const selling = Number(pricing?.sellingPrice);
  if (pricing?.sellingPrice == null || !Number.isFinite(selling) || selling <= 0) return null;
  const list = Number(pricing?.mrp ?? pricing?.compareAtPrice);
  if (Number.isFinite(list) && list > selling) {
    return { price: `${list.toFixed(2)} INR`, salePrice: `${selling.toFixed(2)} INR` };
  }
  return { price: `${selling.toFixed(2)} INR`, salePrice: null };
}

/**
 * Merchant Center `age_group` from the stored minimum age (MONTHS). Google's
 * buckets: newborn 0–3 months, infant 3–12 months, toddler 1–5 years,
 * kids 5–13 years, adult 13+. Omitted when no age is stored, or when the
 * product name contradicts the stored age.
 */
export function merchantAgeGroup(ageMinMonths: number | null | undefined, productName = ''): string | null {
  if (ageMinMonths == null || !Number.isFinite(ageMinMonths) || ageMinMonths < 0) return null;
  // Some stored ages contradict the product (a "for Toddlers" toy stored as 216
  // months+). Sending that to Merchant Center would mislabel the listing, so a
  // baby/toddler name with a 3-years-plus minimum gets no age_group at all.
  if (/\b(baby|babies|infant|newborn|toddlers?)\b/i.test(productName) && ageMinMonths >= 36) return null;
  if (ageMinMonths < 3) return 'newborn';
  if (ageMinMonths < 12) return 'infant';
  if (ageMinMonths < 60) return 'toddler';
  if (ageMinMonths < 156) return 'kids';
  return 'adult';
}

/**
 * Delivery charge for buying this one item alone, per the approved rule in
 * apps/api/src/modules/cart/shipping-rule.ts (subtotal under ₹300 → ₹49,
 * otherwise free). Keep both numbers in step with that file.
 */
export const FEED_FREE_SHIPPING_THRESHOLD = 300;
export const FEED_STANDARD_SHIPPING_FEE = 49;

export function merchantShipping(sellingPrice: string | number | null | undefined): string | null {
  const price = Number(sellingPrice);
  if (sellingPrice == null || !Number.isFinite(price) || price <= 0) return null;
  const fee = price >= FEED_FREE_SHIPPING_THRESHOLD ? 0 : FEED_STANDARD_SHIPPING_FEE;
  return `<g:shipping><g:country>IN</g:country><g:price>${fee.toFixed(2)} INR</g:price></g:shipping>`;
}
