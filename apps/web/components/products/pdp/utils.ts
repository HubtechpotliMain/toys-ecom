import type { PDPView, ProductViewVariant } from '@repo/types';
import { calculateDiscount, formatPrice } from '@/lib/format';

/**
 * The price pair to show for the variant the shopper has selected.
 *
 * Both values are read from the selected variant first, so switching from a
 * ₹1,499 / ₹1,999 variant to a ₹1,699 / ₹2,199 one moves the struck-through
 * price too — the product-level pricing is only a fallback for products that
 * have no per-variant pricing.
 *
 * `mrp` is the canonical struck-through amount and `compareAtPrice` the legacy
 * column it falls back to — the same precedence the API's ProductView assembler
 * applies. Reading `compareAtPrice` alone meant every variant whose MRP was set
 * through the admin (which writes `mrp`) rendered with no MRP and no discount
 * badge at all, while the product cards — which already preferred `mrp` —
 * showed both. The two disagreeing is what made MRP look like it never saved.
 */
export function getDisplayPrice(product: PDPView, variant?: ProductViewVariant | null) {
  const price = variant?.pricing?.sellingPrice ?? product.pricing?.sellingPrice ?? '0';
  const variantMrp = variant?.pricing?.mrp ?? variant?.pricing?.compareAtPrice ?? null;
  const productMrp = product.pricing?.mrp ?? product.pricing?.compareAtPrice ?? null;
  // A selected variant owns its pricing outright: never fall back to the
  // product-level MRP while showing that variant's selling price, or the pair
  // on screen describes two different SKUs.
  const compareAt = variant ? variantMrp : productMrp;
  const discount = calculateDiscount(price, compareAt);
  const savings = compareAt ? parseFloat(compareAt) - parseFloat(price) : 0;
  return { price, compareAt, discount, savings: savings > 0 ? savings : 0 };
}

export function formatAgeRange(ageMin: number | null, ageMax: number | null): string | null {
  if (ageMin == null && ageMax == null) return null;
  const minY = ageMin != null ? Math.floor(ageMin / 12) : 0;
  const maxY = ageMax != null ? Math.floor(ageMax / 12) : null;
  if (maxY != null) return `${minY}–${maxY} years`;
  return `${minY}+ years`;
}

export function formatSavings(amount: number) {
  return formatPrice(amount);
}

export function variantInStock(v: ProductViewVariant | undefined | null) {
  return Boolean(v?.inventory?.inStock);
}
