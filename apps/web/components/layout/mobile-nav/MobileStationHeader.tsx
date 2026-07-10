'use client';

import { X } from 'lucide-react';
import { motion } from 'framer-motion';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { mobileNavHeader } from '@/components/layout/mobile-nav/MobileNavMotion';
import { cn } from '@/lib/utils';

interface MobileStationHeaderProps {
  onClose: () => void;
  closeButtonRef: React.RefObject<HTMLButtonElement | null>;
}

export function MobileStationHeader({ onClose, closeButtonRef }: MobileStationHeaderProps) {
  return (
    <motion.header
      initial={mobileNavHeader.initial}
      animate={mobileNavHeader.animate}
      className="shrink-0 border-b border-border/30 px-4 pb-4 pt-[max(0.75rem,env(safe-area-inset-top))]"
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          ref={closeButtonRef}
          onClick={onClose}
          aria-label="Close station directory"
          className={cn(
            'flex h-11 w-11 shrink-0 items-center justify-center rounded-full',
            'text-muted-foreground transition-colors duration-swift hover:bg-surface-mist hover:text-foreground',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
          )}
        >
          <X className="h-5 w-5" strokeWidth={1.75} />
        </button>
        <div className="flex min-w-0 flex-1 flex-col items-center text-center">
          <BrandLogo className="mx-auto h-9 w-auto max-h-9" />
          <p className="mt-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-joy-600">
            The Station of Joy
          </p>
        </div>
        <div className="h-11 w-11 shrink-0" aria-hidden />
      </div>
    </motion.header>
  );
}
