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
  /** Override the compact label shown on narrow/mobile cards (e.g. "Sold Out") */
  shortLabel?: string;
  className?: string;
}

/** Spark yellow Add Cart — always visible (mobile + desktop), ≥44px touch.
 * Label itself swaps to a compact form on narrow cards via container query —
 * both spans render so there's no client-side measuring or layout shift. */
export function ProductCardActions({
  onAddToCart,
  adding = false,
  disabled = false,
  label,
  shortLabel,
  className,
}: ProductCardActionsProps) {
  const text = label ?? (adding ? 'Adding' : 'Add to Cart');
  const compact = shortLabel ?? (disabled ? text : adding ? 'Adding' : 'Add');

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
        <span className={styles.btnLabelFull}>{text}</span>
        <span className={styles.btnLabelShort}>{compact}</span>
      </button>
    </div>
  );
}
