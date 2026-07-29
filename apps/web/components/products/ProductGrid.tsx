import type { ProductListItem } from '@repo/types';
import { ProductCard } from './ProductCard';

interface ProductGridProps {
  products: ProductListItem[];
}

/**
 * Responsive product grid tuned for ~320px cards:
 * mobile 2 · tablet 3 · laptop 4 · wide 5
 */
export function ProductGrid({ products }: ProductGridProps) {
  if (!products?.length) {
    return null;
  }

  return (
    <div className="grid grid-cols-2 gap-4 sm:gap-5 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 xl:gap-6">
      {products.map((product, i) => (
        <ProductCard
          key={product.id}
          product={product}
          priorityImage={i < 5}
          showWishlist
          showBadge
        />
      ))}
    </div>
  );
}
