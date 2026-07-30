'use client';

import { ShoppingCart } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductCardActionsProps {
  onAddToCart: () => void;
  adding?: boolean;
  disabled?: boolean;
  className?: string;
}

/** Full-width joy-orange Add to Cart — hidden on mobile via CSS (tap-to-PDP) */
export function ProductCardActions({
  onAddToCart,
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
        aria-label={adding ? 'Adding to cart' : 'Add to cart'}
      >
        <ShoppingCart className={styles.btnIcon} aria-hidden />
        {adding ? 'Adding…' : 'Add to Cart'}
      </button>
    </div>
  );
}
