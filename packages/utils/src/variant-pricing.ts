/**
 * The one place that decides what price pair a shopper sees for a variant.
 *
 * Two columns carry "the crossed-out price" on `product_variants`:
 *
 *   `mrp`               — canonical. What the admin's MRP field writes.
 *   `compare_at_price`  — legacy. Pre-dates the `mrp` column and still holds
 *                         the value for older rows, so it stays a read
 *                         fallback and nothing new should write it.
 *
 * Reading only one of them is what made the catalogue disagree with itself:
 * product cards preferred `mrp`, the product page read `compare_at_price`, and
 * the discount badge was computed from a third value again. Everything now
 * calls this function, so those three can no longer drift apart.
 *
 * Inheritance: a variant with no MRP of its own falls back to the product's
 * default pricing, so adding a colour without retyping the MRP still shows the
 * saving. An inherited value is flagged (`inherited: true`) so the admin editor
 * can show it as a placeholder rather than as a stored value — otherwise simply
 * opening the page and saving would silently turn a fallback into real data.
 *
 * A fallback is only ever used when it is strictly greater than the variant's
 * own selling price. That guard is what stops a ₹1,540 variant inheriting a
 * ₹1,499 product MRP and rendering a negative discount.
 */

export interface ResolvedVariantPricing {
  /** What the shopper pays. */
  sellingPrice: string;
  /** The crossed-out price, or null when there is no genuine saving to show. */
  mrp: string | null;
  /** True when `mrp` came from the product default rather than this variant. */
  mrpInherited: boolean;
  /** Whole-percent saving off `mrp`, or null when there is none. */
  discountPercent: number | null;
}

export interface VariantPricingInput {
  /** The variant's own selling price; falls back to the product base price. */
  price?: string | number | null;
  /** The variant's own MRP (`product_variants.mrp`). */
  mrp?: string | number | null;
  /** The variant's legacy compare-at value. */
  compareAtPrice?: string | number | null;
}

export interface PricingFallback {
  /** Product base price, used when a variant has no price of its own. */
  basePrice?: string | number | null;
  /** MRP to inherit — the default variant's, then the product's compare-at. */
  mrp?: string | number | null;
  compareAtPrice?: string | number | null;
}

/** A finite, strictly positive amount, or null. Tolerates '', null, NaN, '  '. */
function amount(value: string | number | null | undefined): number | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'string' && value.trim() === '') return null;
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n;
}

/** First usable amount in the list. */
function firstAmount(...values: Array<string | number | null | undefined>): number | null {
  for (const v of values) {
    const n = amount(v);
    if (n !== null) return n;
  }
  return null;
}

/** numeric(12,2) — every amount crosses the wire as a fixed-scale string. */
const money = (n: number) => n.toFixed(2);

export function resolveVariantPricing(
  variant: VariantPricingInput,
  fallback: PricingFallback = {},
): ResolvedVariantPricing {
  const selling = firstAmount(variant.price, fallback.basePrice) ?? 0;

  const own = firstAmount(variant.mrp, variant.compareAtPrice);
  const inheritedCandidate = firstAmount(fallback.mrp, fallback.compareAtPrice);

  let mrp: number | null = null;
  let inherited = false;

  if (own !== null) {
    // An explicit MRP at or below the selling price is not a saving, so nothing
    // is crossed out — but it is the variant's own value, so it never falls
    // back to the product's (which would misrepresent this variant).
    mrp = own > selling ? own : null;
  } else if (inheritedCandidate !== null && inheritedCandidate > selling) {
    mrp = inheritedCandidate;
    inherited = true;
  }

  const discountPercent =
    mrp !== null && selling > 0 ? Math.round(((mrp - selling) / mrp) * 100) : null;

  return {
    sellingPrice: money(selling),
    mrp: mrp !== null ? money(mrp) : null,
    mrpInherited: inherited,
    discountPercent: discountPercent && discountPercent > 0 ? discountPercent : null,
  };
}
