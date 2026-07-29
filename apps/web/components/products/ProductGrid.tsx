import type { ProductListItem } from '@repo/types';
import { ProductCard } from './ProductCard';

interface ProductGridProps {
  products: ProductListItem[];
}

/**
 * Responsive grid (never stretch):
 * mobile 2 · tablet 2 · laptop 3 · desktop 4
 */
export function ProductGrid({ products }: ProductGridProps) {
  if (!products?.length) {
    return null;
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 xl:gap-6">
      {products.map((product, i) => (
        <ProductCard
          key={product.id}
          product={product}
          priorityImage={i < 4}
          showWishlist
          showBadge
        />
      ))}
    </div>
  );
}
