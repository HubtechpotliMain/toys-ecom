'use client';

import type { SearchView } from '@repo/types';
import { ProductGrid } from './ProductGrid';
import { useProductView } from '@/hooks/use-product-view';

interface ProductListingProps {
  products: SearchView[];
  variant?: 'boarding' | 'catalog';
}

/**
 * Thin client wrapper around ProductGrid that reads the persisted
 * grid/list preference (set via ProductViewToggle, e.g. in PlpToolbar) and
 * renders accordingly. Kept separate from ProductGrid itself so ProductGrid
 * stays a plain server-renderable component for callers that don't need
 * the toggle (homepage rails, recommendations, etc.).
 */
export function ProductListing({ products, variant = 'catalog' }: ProductListingProps) {
  const { view } = useProductView();
  return <ProductGrid products={products} variant={variant} layout={view} />;
}
