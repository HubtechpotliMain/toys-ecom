import type { SearchView } from '@repo/types';
import { ProductCard } from './ProductCard';
import { ProductCardSkeleton } from './card/ProductCardSkeleton';
import { toProductCardProduct } from '@/lib/product-view/adapters';

interface ProductGridProps {
  products: SearchView[];
  /** Default `catalog` for PLP density; use `boarding` for homepage rails with CTAs. */
  variant?: 'boarding' | 'catalog';
  /** `grid` (default) = 2/3/4-col tiles. `list` = single-column info-dense rows. */
  layout?: 'grid' | 'list';
  /** `with-sidebar`: the grid shares the row with a filter column (search), so 3 columns until xl. */
  columns?: 'default' | 'with-sidebar';
  /** `roomy` keeps one 16px gap at every width (the age and interest pages). */
  gap?: 'default' | 'roomy';
  /**
   * Cards still to come (continuous loading). They hold their place INSIDE
   * the grid as skeletons, so the next batch lands exactly where they were:
   * nothing on screen moves and the footer stays below the fold until the
   * list really ends.
   */
  pendingCount?: number;
}

const GRID_COLUMNS = {
  default: 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4',
  'with-sidebar': 'grid-cols-2 sm:grid-cols-3 xl:grid-cols-4',
} as const;

/**
 * Play Stage grid: mobile 2 · tablet 3 · desktop 4
 * Equal card heights via CSS grid + card height 100%.
 * `layout="list"` swaps to stacked horizontal rows using the same ProductCard,
 * same data adapter, same wishlist/cart logic — only the container + card
 * `variant` change.
 */
export function ProductGrid({ products, variant = 'catalog', layout = 'grid', columns = 'default', gap = 'default', pendingCount = 0 }: ProductGridProps) {
  const pending =
    pendingCount > 0
      ? Array.from({ length: pendingCount }, (_, i) => (
          // Keyed by its place in the WHOLE list: when a batch lands, the
          // placeholder in slot 24 goes away and product 24 takes that slot.
          // (Keyed from 0, the same placeholder nodes were reused and pushed
          // to the end, and the browser's scroll position followed them.)
          <ProductCardSkeleton
            key={`pending-${(products?.length ?? 0) + i}`}
            variant={layout === 'list' ? 'list' : variant}
            quiet
            className="cv-auto-card"
          />
        ))
      : null;
  if (!products?.length) {
    return null;
  }

  if (layout === 'list') {
    return (
      <div className="flex flex-col gap-3">
        {products.map((product, i) => (
          <ProductCard
            key={product.id}
            product={toProductCardProduct(product)}
            variant="list"
            priorityImage={i < 2}
            showWishlist
            showBadge
          />
        ))}
        {pending}
      </div>
    );
  }

  return (
    <div className={`grid ${GRID_COLUMNS[columns]} items-stretch ${gap === 'roomy' ? 'gap-4' : 'gap-1.5 sm:gap-3 lg:gap-4'}`}>
      {products.map((product, i) => (
        <ProductCard
          key={product.id}
          product={toProductCardProduct(product)}
          variant={variant}
          priorityImage={i < 4}
          deferRender={i >= 8}
          showWishlist
          showBadge
          showQuickView={variant === 'catalog'}
        />
      ))}
      {pending}
    </div>
  );
}
