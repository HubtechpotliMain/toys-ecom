import { formatAgeRangeMonths } from '@/lib/format-age';
import type { CardView } from '@repo/types';

export type ProductCardSize = 'sm' | 'md' | 'lg';

export type ProductCardBadgeKind =
  | 'bestseller'
  | 'ai_pick'
  | 'new_arrival'
  | 'premium'
  | 'collector'
  | 'sale'
  | 'limited'
  | 'gift'
  | 'gift_eligible'
  | 'bundle'
  | 'personalization'
  | string;

/** CardView plus optional storefront UI overrides */
export type ProductCardProduct = CardView & {
  /** Explicit badge override; otherwise derived from flags / pricing */
  badge?: ProductCardBadgeKind | null;
  /** e.g. "Tomorrow", "Today", "2 Days", "Pre-order" */
  dispatchEta?: string | null;
  freeDelivery?: boolean;
  categoryName?: string | null;
  /** Recommended age range, e.g. ageMin: 3, ageMax: 6 → "Ages 3–6" */
  ageMin?: number | null;
  ageMax?: number | null;
  /** Explicit availability for empty states without schema change */
  availability?:
    | 'in_stock'
    | 'out_of_stock'
    | 'sold_out'
    | 'unavailable'
    | 'coming_soon'
    | 'preorder'
    | null;
};

export interface ProductCardProps {
  product: ProductCardProduct;
  size?: ProductCardSize;
  /** `catalog` = PLP tile; `boarding` = homepage rails; `list` = horizontal row
   *  (search/category list view). All three share the same data + cart/wishlist logic. */
  variant?: 'boarding' | 'catalog' | 'list';
  showQuickView?: boolean;
  showWishlist?: boolean;
  showCompare?: boolean;
  showBadge?: boolean;
  /** Prefer over legacy `priority` */
  priorityImage?: boolean;
  /** Skip style, layout and paint until near the viewport (content-visibility). For cards far below the fold. */
  deferRender?: boolean;
  /** @deprecated use priorityImage */
  priority?: boolean;
  defaultVariantId?: string;
  onQuickView?: () => void;
  onQuickAdd?: () => void;
  onBuyNow?: () => void;
}

/**
 * Stars are shown once at least this many shoppers have reviewed a product.
 * "5.0" from one review says very little and reads as inflated; the product
 * page still shows every review.
 */
export const MIN_REVIEWS_FOR_RATING = 3;

export function resolveRating(product: ProductCardProduct): number | null {
  const value = product.averageRating;
  if (value == null || Number.isNaN(Number(value))) return null;
  if ((product.reviewCount ?? 0) < MIN_REVIEWS_FOR_RATING) return null;
  return Math.max(0, Math.min(5, Number(value)));
}

/** "Ages 3–5" / "Ages 8+" / "Ages 0–12 months" — omitted entirely when no age data. Bounds are months. */
export function resolveAgeLabel(product: ProductCardProduct): string | null {
  return formatAgeRangeMonths(product.ageMin, product.ageMax, { style: 'card' });
}

export function resolveBadge(product: ProductCardProduct): ProductCardBadgeKind | null {
  if (product.badge) return product.badge;
  // "Bestseller" only when sales say so (`bestSeller` is computed from units
  // sold). `featured` is a merchandiser's pick, not a sales fact: it used to
  // put "Bestseller" on every featured product, whole rows of them.
  if (product.flags?.bestSeller) return 'bestseller';
  if (product.flags?.trending) return 'trending';
  if (product.flags?.newArrival) return 'new_arrival';
  const price = Number(product.pricing?.sellingPrice);
  const compare =
    product.pricing?.compareAtPrice != null ? Number(product.pricing.compareAtPrice) : NaN;
  if (Number.isFinite(price) && Number.isFinite(compare) && compare > price) {
    return 'sale';
  }
  return null;
}

export type DispatchTone = 'default' | 'oos' | 'muted';

export function resolveAvailability(
  product: ProductCardProduct,
): NonNullable<ProductCardProduct['availability']> {
  if (product.availability) return product.availability;
  if (product.inStock === false) return 'out_of_stock';
  return 'in_stock';
}

/**
 * Whether this product alone qualifies for free delivery. Delivery is free when
 * the order's merchandise subtotal reaches the threshold, so a single unit at
 * or above it always qualifies; anything cheaper depends on the rest of the
 * cart and is not advertised as free. An explicit `freeDelivery` flag wins;
 * with no readable threshold no claim is made.
 */
export function qualifiesForFreeDelivery(
  product: ProductCardProduct,
  freeDeliveryThreshold: number | null,
): boolean {
  if (product.freeDelivery != null) return product.freeDelivery;
  if (freeDeliveryThreshold == null) return false;
  const price = Number(product.pricing?.sellingPrice);
  return Number.isFinite(price) && price >= freeDeliveryThreshold;
}

/**
 * Whisper labels — max 24 chars; stock states never invent a second badge.
 *
 * In stock reads "In stock", not "Ships Tomorrow": no dispatch promise is made
 * unless the product carries a real `dispatchEta`.
 */
export function resolveDispatch(
  product: ProductCardProduct,
  freeDeliveryThreshold: number | null = null,
): {
  label: string;
  tone: DispatchTone;
  freeDelivery: boolean;
  ctaLabel: string;
  ctaDisabled: boolean;
} {
  const availability = resolveAvailability(product);
  const custom = product.dispatchEta?.trim();

  switch (availability) {
    case 'out_of_stock':
      return {
        label: custom || 'Out of Stock',
        tone: 'oos',
        freeDelivery: false,
        ctaLabel: 'Sold Out',
        ctaDisabled: true,
      };
    case 'sold_out':
      return {
        label: custom || 'Sold Out',
        tone: 'oos',
        freeDelivery: false,
        ctaLabel: 'Sold Out',
        ctaDisabled: true,
      };
    case 'unavailable':
      return {
        label: custom || 'Unavailable',
        tone: 'muted',
        freeDelivery: false,
        ctaLabel: 'Unavailable',
        ctaDisabled: true,
      };
    case 'coming_soon':
      return {
        label: custom || 'Coming Soon',
        tone: 'muted',
        freeDelivery: false,
        ctaLabel: 'Coming Soon',
        ctaDisabled: true,
      };
    case 'preorder':
      return {
        label: custom || 'Pre-order',
        tone: 'default',
        freeDelivery: qualifiesForFreeDelivery(product, freeDeliveryThreshold),
        ctaLabel: 'Pre-order',
        ctaDisabled: false,
      };
    default:
      return {
        label: custom || 'In stock',
        tone: 'default',
        freeDelivery: qualifiesForFreeDelivery(product, freeDeliveryThreshold),
        ctaLabel: 'Add Cart',
        ctaDisabled: false,
      };
  }
}
