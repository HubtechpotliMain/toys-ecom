'use client';

import { useCallback, useEffect, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ShoppingBag } from 'lucide-react';
import { CartBadge } from '@/components/commerce/CartBadge';
import { useCartUI } from '@/stores/cart-store';
import { useCart } from '@/hooks/use-cart';
import { tapMotion } from '@/lib/header-motion';
import { cn } from '@/lib/utils';

interface HeaderShoppingBagProps {
  className?: string;
  /** Desktop header: render "Cart (N)" instead of an icon-only bubble, so
   * the primary purchase action reads as an actual cart control rather than
   * an unlabeled floating icon (icon-only stays the default for the mobile
   * header, where space is tight and a bottom-nav/cart-drawer pattern is
   * already the convention). */
  showLabel?: boolean;
}

export function HeaderShoppingBag({ className, showLabel = false }: HeaderShoppingBagProps) {
  const { openCart } = useCartUI();
  const { cart } = useCart();
  const reducedMotion = useReducedMotion();
  const [hasMounted, setHasMounted] = useState(false);

  useEffect(() => { setHasMounted(true); }, []);

  // During SSR and initial hydration, render 0 to match server output and avoid error #418.
  // After mount, show the real count from the persisted cart store.
  const itemCount = hasMounted ? (cart?.itemCount ?? 0) : 0;

  const handleClick = useCallback(() => {
    openCart();
  }, [openCart]);

  if (showLabel) {
    return (
      <motion.button
        type="button"
        tabIndex={0}
        onClick={handleClick}
        whileTap={reducedMotion ? undefined : { scale: [1, 0.97, 1] }}
        transition={tapMotion}
        className={cn(
          'flex h-11 items-center gap-2 rounded-full px-3',
          'text-surface-ink-muted transition-[color,transform,box-shadow] duration-swift ease-delight',
          'hover:-translate-y-0.5 hover:text-joy-600 hover:shadow-soft',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
          className,
        )}
        aria-label={`Shopping bag with ${itemCount} items`}
        aria-haspopup="dialog"
      >
        <span className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-mist">
          <ShoppingBag className="h-5 w-5" strokeWidth={1.75} />
          <CartBadge count={itemCount} />
        </span>
        <span className="text-mp-sm font-semibold text-mp-text-primary">
          Cart{itemCount > 0 ? ` (${itemCount})` : ''}
        </span>
        <span className="sr-only" aria-live="polite" aria-atomic="true">
          {itemCount} items in shopping bag
        </span>
      </motion.button>
    );
  }

  return (
    <motion.button
      type="button"
      tabIndex={0}
      onClick={handleClick}
      whileTap={reducedMotion ? undefined : { scale: [1, 0.97, 1] }}
      transition={tapMotion}
      className={cn(
        'relative flex h-11 w-11 items-center justify-center rounded-full',
        'text-surface-ink-muted transition-[color,transform,box-shadow] duration-swift ease-delight',
        'hover:-translate-y-0.5 hover:text-joy-600 hover:shadow-soft',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
        className,
      )}
      aria-label={`Shopping bag with ${itemCount} items`}
      aria-haspopup="dialog"
    >
      <ShoppingBag className="h-6 w-6" strokeWidth={1.75} />
      <CartBadge count={itemCount} />
      <span className="sr-only" aria-live="polite" aria-atomic="true">
        {itemCount} items in shopping bag
      </span>
    </motion.button>
  );
}
