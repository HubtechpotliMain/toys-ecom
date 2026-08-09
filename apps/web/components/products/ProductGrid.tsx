import type { SearchView } from '@repo/types';
import { ProductCard } from './ProductCard';
import { toProductCardProduct } from '@/lib/product-view/adapters';

interface ProductGridProps {
  products: SearchView[];
  /** Default `catalog` for PLP density; use `boarding` for homepage rails with CTAs. */
  variant?: 'boarding' | 'catalog';
}

/**
 * Play Stage grid: mobile 2 · tablet 3 · desktop 4
 * Equal card heights via CSS grid + card height 100%.
 */
export function ProductGrid({ products, variant = 'catalog' }: ProductGridProps) {
  if (!products?.length) {
    return null;
  }

  return (
    <div className="grid grid-cols-2 items-stretch gap-mp-6 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 xl:grid-cols-5 lg:gap-3">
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
