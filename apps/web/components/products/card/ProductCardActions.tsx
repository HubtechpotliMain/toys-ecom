'use client';

import { Check } from 'lucide-react';
import { CardIcon } from './StarSprite';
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
  added = false,
  disabled = false,
  label,
  shortLabel,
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
          <CardIcon name="cart" className={styles.btnIcon} />
        ) : null}
        {text}
      </button>
    </div>
  );
}
