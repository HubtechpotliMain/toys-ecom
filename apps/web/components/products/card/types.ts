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
  | string;

/** CardView plus optional storefront UI overrides */
export type ProductCardProduct = CardView & {
  /** Explicit badge override; otherwise derived from flags / pricing */
  badge?: ProductCardBadgeKind | null;
  /** e.g. "Tomorrow", "Today", "2 Days" */
  dispatchEta?: string | null;
  freeDelivery?: boolean;
  categoryName?: string | null;
};

export interface ProductCardProps {
  product: ProductCardProduct;
  size?: ProductCardSize;
  /** `catalog` = PLP tile; `boarding` = homepage rails. Both show full-width ATC. */
  variant?: 'boarding' | 'catalog';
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

export function resolveBadge(product: ProductCardProduct): ProductCardBadgeKind | null {
  if (product.badge) return product.badge;
  if (product.flags?.featured || product.flags?.bestSeller) return 'bestseller';
  if (product.flags?.newArrival) return 'new_arrival';
  const price = Number(product.pricing?.sellingPrice);
  const compare =
    product.pricing?.compareAtPrice != null ? Number(product.pricing.compareAtPrice) : NaN;
  if (Number.isFinite(price) && Number.isFinite(compare) && compare > price) {
    return 'sale';
  }
  return null;
}

export function resolveDispatch(product: ProductCardProduct): string {
  if (product.dispatchEta?.trim()) return product.dispatchEta.trim();
  if (product.inStock === false) return 'Awaiting stock';
  return 'Tomorrow';
}
