'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Menu } from 'lucide-react';
import { tapMotion } from '@/lib/header-motion';
import { cn } from '@/lib/utils';

interface HeaderMobileMenuButtonProps {
  onClick: () => void;
  className?: string;
}

export function HeaderMobileMenuButton({ onClick, className }: HeaderMobileMenuButtonProps) {
  const reducedMotion = useReducedMotion();

  return (
    <motion.button
      type="button"
      tabIndex={0}
      onClick={onClick}
      aria-label="Open station directory"
      aria-haspopup="dialog"
      whileTap={reducedMotion ? undefined : { scale: [1, 0.96, 1] }}
      transition={tapMotion}
      className={cn(
        'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
        'text-surface-ink-muted transition-[color,transform] duration-swift',
        'hover:-translate-y-0.5 hover:text-joy-700',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
        className,
      )}
    >
      <Menu className="h-6 w-6" strokeWidth={1.75} aria-hidden />
    </motion.button>
  );
}
