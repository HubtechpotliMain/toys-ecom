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

/** Equal 44px CTAs — short labels kick in under @container 260px so text never wraps */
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
        <span className={styles.btnLabelFull}>{adding ? 'Adding…' : 'Add to Cart'}</span>
        <span className={styles.btnLabelShort}>{adding ? '…' : 'Cart'}</span>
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
        <span className={styles.btnLabelFull}>Buy Now</span>
        <span className={styles.btnLabelShort}>Buy</span>
      </button>
    </div>
  );
}
