'use client';

import { memo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';
import { headerEaseOut, tapMotion } from '@/lib/header-motion';

interface CartBadgeProps {
  count: number;
  className?: string;
}

export const CartBadge = memo(function CartBadge({ count, className }: CartBadgeProps) {
  const reducedMotion = useReducedMotion();

  if (count <= 0) return null;

  return (
    <motion.span
      key={count}
      initial={reducedMotion ? false : { scale: 0.9, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ duration: tapMotion.duration, ease: headerEaseOut }}
      className={cn(
        'absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-joy-600 px-1',
        'text-[10px] font-semibold leading-none text-white',
        className,
      )}
      aria-hidden
    >
      {count > 99 ? '99+' : count}
    </motion.span>
  );
});
