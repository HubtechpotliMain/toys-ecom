'use client';

import { useCallback } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ShoppingBag } from 'lucide-react';
import { CartBadge } from '@/components/commerce/CartBadge';
import { useCartUI } from '@/stores/cart-store';
import { useCart } from '@/hooks/use-cart';
import { tapMotion } from '@/lib/header-motion';
import { cn } from '@/lib/utils';

interface HeaderShoppingBagProps {
  className?: string;
}

export function HeaderShoppingBag({ className }: HeaderShoppingBagProps) {
  const { openCart } = useCartUI();
  const { cart } = useCart();
  const reducedMotion = useReducedMotion();
  const itemCount = cart?.itemCount ?? 0;

  const handleClick = useCallback(() => {
    openCart();
  }, [openCart]);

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
