import type { SearchView } from '@repo/types';
import { ProductCard } from './ProductCard';
import { toProductCardProduct } from '@/lib/product-view/adapters';

interface ProductGridProps {
  products: SearchView[];
  /** Default `catalog` for PLP density; use `boarding` for homepage rails with CTAs. */
  variant?: 'boarding' | 'catalog';
}

/**
 * Responsive catalog grid:
 * mobile 2 (tight) · tablet 3 · desktop 5
 * Mobile cards omit ATC (CSS); tablet+ show full-width joy ATC.
 */
export function ProductGrid({ products, variant = 'catalog' }: ProductGridProps) {
  if (!products?.length) {
    return null;
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 md:gap-5 lg:grid-cols-5 lg:gap-6">
      {products.map((product, i) => (
        <ProductCard
          key={product.id}
          product={toProductCardProduct(product)}
          variant={variant}
          priorityImage={i < 5}
          showWishlist
          showBadge
          showQuickView={variant === 'catalog'}
        />
      ))}
    </div>
  );
}
