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
  /** @deprecated use priorityImage */
  priority?: boolean;
  defaultVariantId?: string;
  onQuickView?: () => void;
  onQuickAdd?: () => void;
  onBuyNow?: () => void;
}

export function resolveRating(product: ProductCardProduct): number | null {
  const value = product.averageRating;
  if (value == null || Number.isNaN(Number(value))) return null;
  return Math.max(0, Math.min(5, Number(value)));
}

/** "Ages 3–6" / "Ages 8+" / "Ages up to 2" — omitted entirely when no age data */
export function resolveAgeLabel(product: ProductCardProduct): string | null {
  const min = product.ageMin;
  const max = product.ageMax;
  if (min == null && max == null) return null;
  if (min != null && max != null) return min === max ? `Age ${min}` : `Ages ${min}–${max}`;
  if (min != null) return `Ages ${min}+`;
  return `Ages up to ${max}`;
}

export function resolveBadge(product: ProductCardProduct): ProductCardBadgeKind | null {
  if (product.badge) return product.badge;
  if (product.flags?.featured || product.flags?.bestSeller) return 'bestseller';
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

/** Whisper labels — max 24 chars; stock states never invent a second badge */
export function resolveDispatch(product: ProductCardProduct): {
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
        freeDelivery: product.freeDelivery === true,
        ctaLabel: 'Pre-order',
        ctaDisabled: false,
      };
    default:
      return {
        label: custom || 'Tomorrow',
        tone: 'default',
        freeDelivery: product.freeDelivery !== false,
        ctaLabel: 'Add Cart',
        ctaDisabled: false,
      };
  }
}
