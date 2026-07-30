import type { ProductListItem } from '@repo/types';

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

export type ProductCardProduct = ProductListItem & {
  /** Average rating 0–5 */
  rating?: number | null;
  averageRating?: number | null;
  reviewCount?: number | null;
  /** Explicit badge override; otherwise derived from isFeatured */
  badge?: ProductCardBadgeKind | null;
  /** e.g. "Tomorrow", "Today", "2 Days" */
  dispatchEta?: string | null;
  freeDelivery?: boolean;
  inStock?: boolean;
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
  const value = product.rating ?? product.averageRating;
  if (value == null || Number.isNaN(Number(value))) return null;
  return Math.max(0, Math.min(5, Number(value)));
}

export function resolveBadge(product: ProductCardProduct): ProductCardBadgeKind | null {
  if (product.badge) return product.badge;
  if (product.isFeatured) return 'bestseller';
  const price = Number(product.basePrice);
  const compare = product.compareAtPrice != null ? Number(product.compareAtPrice) : NaN;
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
