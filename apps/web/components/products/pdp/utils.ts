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
  const pricing = variant?.pricing ?? product.pricing;
  const price = pricing?.sellingPrice ?? '0';
  // `mrp` arrives already resolved by the API: the variant's own value, or the
  // product default inherited when it has none, and null when there is no real
  // saving. The fallback chain lives in `resolveVariantPricing` (@repo/utils)
  // so the page, the cards and the cart cannot drift apart — this used to read
  // `compareAtPrice` alone, which is why a variant priced through the admin
  // (which writes `mrp`) showed a bare selling price and no discount.
  const compareAt = pricing?.mrp ?? pricing?.compareAtPrice ?? null;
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

/**
 * A full-bleed white band on phones — how the key product-page blocks are
 * separated on the cream page, the way shoppers know it from the big Indian
 * shopping apps. It cancels the container's 16px gutter so the band touches
 * both screen edges, then puts the gutter back inside. From md up it is a
 * no-op and each section keeps its original desktop look.
 *
 * Only the blocks a shopper acts on get one (photo + buy box, delivery and
 * services, about this toy, details, reviews, questions). Editorial lists stay
 * plain on the cream so the page does not become a stack of identical boxes.
 */
export const PDP_BAND =
  '-mx-4 border-y border-surface-ink/8 bg-white px-4 py-5 md:mx-0 md:border-0 md:bg-transparent md:px-0 md:py-0';

/**
 * "Short point – explanation" or "Short point: explanation" → [point, rest].
 * Written product lists use both shapes; the point is set in semibold so a
 * parent can scan the list. Only a separator in the first 60 characters
 * counts — beyond that it is part of a sentence, not a lead-in — and a line
 * without one comes back whole with `rest` null.
 */
export function splitLead(text: string): [string, string | null] {
  const m = /\s[–-]\s|:\s/.exec(text);
  if (!m || m.index === 0 || m.index > 60) return [text, null];
  const rest = text.slice(m.index + m[0].length).trim();
  return rest ? [text.slice(0, m.index).trim(), rest] : [text, null];
}
