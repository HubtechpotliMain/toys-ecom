'use client';

import { ShoppingCart } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductCardActionsProps {
  onAddToCart: () => void;
  adding?: boolean;
  disabled?: boolean;
  /** Override label — max 2 words (e.g. Sold Out, Pre-order) */
  label?: string;
  className?: string;
}

/** Spark yellow Add Cart — always visible (mobile + desktop), ≥44px touch */
export function ProductCardActions({
  onAddToCart,
  adding = false,
  disabled = false,
  label,
  className,
}: ProductCardActionsProps) {
  const text = label ?? (adding ? 'Adding' : 'Add Cart');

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
        aria-label={disabled ? text : adding ? 'Adding to cart' : 'Add to cart'}
        aria-disabled={disabled || adding}
      >
        {!disabled ? <ShoppingCart className={styles.btnIcon} aria-hidden /> : null}
        {text}
      </button>
    </div>
  );
}
