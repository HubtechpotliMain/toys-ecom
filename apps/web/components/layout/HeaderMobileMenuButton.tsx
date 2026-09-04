'use client';

import { Menu } from 'lucide-react';
import { cn } from '@/lib/utils';

interface HeaderMobileMenuButtonProps {
  onClick: () => void;
  className?: string;
}

/**
 * A press is a CSS state, so `active:scale` replaces framer-motion's whileTap.
 * This component sits in the statically-imported header path, so the library it
 * pulled in landed in the shared layout chunk of every route — for one 150ms
 * transform. `motion-reduce` honours the same preference useReducedMotion() was
 * reading, without the JavaScript.
 */
export function HeaderMobileMenuButton({ onClick, className }: HeaderMobileMenuButtonProps) {
  return (
    <button
      type="button"
      tabIndex={0}
      onClick={onClick}
      aria-label="Open station directory"
      aria-haspopup="dialog"
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
        'text-surface-ink-muted transition-[colors,transform] duration-swift',
        'hover:text-joy-700 active:scale-[0.96] motion-reduce:active:scale-100',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
        className,
      )}
    >
      <Menu className="h-6 w-6" strokeWidth={1.75} aria-hidden />
    </button>
  );
}
