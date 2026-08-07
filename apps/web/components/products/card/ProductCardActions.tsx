'use client';

import { Check, ShoppingCart } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductCardActionsProps {
  onAddToCart: () => void;
  adding?: boolean;
  /** True for ~1.4s after a successful add — shows ✓ checkmark */
  added?: boolean;
  disabled?: boolean;
  /** Override label — max 2 words (e.g. Sold Out, Pre-order) */
  label?: string;
  className?: string;
}

/** Spark yellow Add Cart — always visible (mobile + desktop), ≥44px touch */
export function ProductCardActions({
  onAddToCart,
  adding = false,
  added = false,
  disabled = false,
  label,
  className,
}: ProductCardActionsProps) {
  const text = added ? 'Added!' : (label ?? (adding ? 'Adding' : 'Add Cart'));
  const isAdded = added && !disabled;

  return (
    <div className={cn(styles.actions, className)}>
      <button
        type="button"
        className={cn(styles.btnPrimary, isAdded && styles.btnAdded)}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          onAddToCart();
        }}
        disabled={disabled || adding}
        aria-label={
          isAdded ? 'Added to cart' :
          disabled ? text :
          adding ? 'Adding to cart' : 'Add to cart'
        }
        aria-disabled={disabled || adding}
      >
        {isAdded ? (
          <Check className={cn(styles.btnIcon, styles.btnIconAdded)} aria-hidden />
        ) : !disabled ? (
          <ShoppingCart className={styles.btnIcon} aria-hidden />
        ) : null}
        {text}
      </button>
    </div>
  );
}
