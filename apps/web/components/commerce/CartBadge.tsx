'use client';

import { memo } from 'react';
import { cn } from '@/lib/utils';

interface CartBadgeProps {
  count: number;
  className?: string;
}

/**
 * A scale-and-fade entrance on a single element.
 *
 * This used to be a framer-motion `motion.span`, which put the whole animation
 * library into the shared layout chunk of every route for one 150ms transform.
 * The CSS keyframe does the same thing, and `motion-reduce:animate-none`
 * replaces the useReducedMotion() hook — the media query is what that hook was
 * reading anyway, and honouring it in CSS costs no JavaScript.
 *
 * `key={count}` is retained so React remounts the element when the number
 * changes, which is what re-triggers the animation.
 */
export const CartBadge = memo(function CartBadge({ count, className }: CartBadgeProps) {
  if (count <= 0) return null;

  return (
    <span
      key={count}
      className={cn(
        'absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-spark-500 px-1',
        'text-[10px] font-semibold leading-none text-surface-ink',
        'animate-badge-in motion-reduce:animate-none',
        className,
      )}
      aria-hidden
    >
      {count > 99 ? '99+' : count}
    </span>
  );
});
