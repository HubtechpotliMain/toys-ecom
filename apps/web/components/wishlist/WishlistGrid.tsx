'use client';

import type { WishlistItem } from '@repo/types';
import { WishlistCard } from './WishlistCard';
import { ProductGridSkeleton } from '@/components/products/card/ProductCardSkeleton';

interface WishlistGridProps {
  items: WishlistItem[];
  loading?: boolean;
  onMoveToCart: (item: WishlistItem) => void;
  onRemove: (item: WishlistItem) => void;
}

export function WishlistGrid({ items, loading, onMoveToCart, onRemove }: WishlistGridProps) {
  if (loading) return <ProductGridSkeleton count={4} />;
  return (
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
      {items.map((item) => (
        <WishlistCard
          key={item.id}
          item={item}
          onMoveToCart={() => onMoveToCart(item)}
          onRemove={() => onRemove(item)}
        />
      ))}
    </div>
  );
}
