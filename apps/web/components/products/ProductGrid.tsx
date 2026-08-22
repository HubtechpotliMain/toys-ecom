import type { SearchView } from '@repo/types';
import { ProductCard } from './ProductCard';
import { toProductCardProduct } from '@/lib/product-view/adapters';

interface ProductGridProps {
  products: SearchView[];
  /** Default `catalog` for PLP density; use `boarding` for homepage rails with CTAs. */
  variant?: 'boarding' | 'catalog';
  /** `grid` (default) = 2/3/4-col tiles. `list` = single-column info-dense rows. */
  layout?: 'grid' | 'list';
}

/**
 * Play Stage grid: mobile 2 · tablet 3 · desktop 4
 * Equal card heights via CSS grid + card height 100%.
 * `layout="list"` swaps to stacked horizontal rows using the same ProductCard,
 * same data adapter, same wishlist/cart logic — only the container + card
 * `variant` change.
 */
export function ProductGrid({ products, variant = 'catalog', layout = 'grid' }: ProductGridProps) {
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
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 items-stretch gap-1.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-4">
      {products.map((product, i) => (
        <ProductCard
          key={product.id}
          product={toProductCardProduct(product)}
          variant={variant}
          priorityImage={i < 4}
          showWishlist
          showBadge
          showQuickView={variant === 'catalog'}
        />
      ))}
    </div>
  );
}
