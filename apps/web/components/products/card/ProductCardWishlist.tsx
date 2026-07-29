'use client';

import { Heart } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductCardWishlistProps {
  active: boolean;
  onToggle: () => void;
  className?: string;
}

export function ProductCardWishlist({ active, onToggle, className }: ProductCardWishlistProps) {
  return (
    <button
      type="button"
      className={cn(styles.wishlist, active && styles.wishlistActive, className)}
      aria-label={active ? 'Remove from wishlist' : 'Add to wishlist'}
      aria-pressed={active}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onToggle();
      }}
    >
      <Heart className={cn(styles.wishlistIcon, active && styles.wishlistIconFilled)} aria-hidden />
    </button>
  );
}
