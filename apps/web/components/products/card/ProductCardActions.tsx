'use client';

import { ShoppingCart, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductCardActionsProps {
  onAddToCart: () => void;
  onBuyNow: () => void;
  adding?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Equal 44px CTAs — hover lift only; no glow / bounce */
export function ProductCardActions({
  onAddToCart,
  onBuyNow,
  adding = false,
  disabled = false,
  className,
}: ProductCardActionsProps) {
  return (
    <div className={cn(styles.actions, className)}>
      <button
        type="button"
        className={styles.btnPrimary}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onAddToCart();
        }}
        disabled={disabled || adding}
        aria-label="Add to cart"
      >
        <ShoppingCart className={styles.btnIcon} aria-hidden />
        {adding ? 'Adding…' : 'Add to Cart'}
      </button>
      <button
        type="button"
        className={styles.btnSecondary}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onBuyNow();
        }}
        disabled={disabled}
        aria-label="Buy now"
      >
        <Zap className={styles.btnIcon} aria-hidden />
        Buy Now
      </button>
    </div>
  );
}
