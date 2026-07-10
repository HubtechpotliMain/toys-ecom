'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { cn } from '@/lib/utils';

interface TrainAnimationProps {
  className?: string;
}

/** Decorative railway train — bottom of hero per brand motion guidelines */
export function TrainAnimation({ className }: TrainAnimationProps) {
  const reducedMotion = useReducedMotion();

  return (
    <div
      className={cn('pointer-events-none absolute inset-x-0 bottom-0 z-10 h-14 overflow-hidden', className)}
      aria-hidden
    >
      <div className="absolute inset-x-0 bottom-3 h-0.5 bg-joy-500/40" />
      <div className="absolute inset-x-0 bottom-2 flex justify-between px-2 opacity-30">
        {Array.from({ length: 24 }).map((_, i) => (
          <span key={i} className="h-1 w-3 rounded-full bg-surface-ink-muted" />
        ))}
      </div>
      <motion.div
        className="absolute bottom-4 flex items-end gap-0.5"
        initial={{ x: '-20%' }}
        animate={reducedMotion ? undefined : { x: '110vw' }}
        transition={
          reducedMotion
            ? undefined
            : {
                duration: 18,
                repeat: Infinity,
                ease: 'linear',
              }
        }
      >
        <div className="flex h-7 w-10 items-center justify-center rounded-l-md bg-trust-700 shadow-soft">
          <div className="h-2 w-2 rounded-full bg-sunrise-500" />
        </div>
        <div className="h-6 w-8 rounded-sm bg-joy-600" />
        <div className="h-6 w-8 rounded-sm bg-joy-500" />
        <div className="h-6 w-8 rounded-sm bg-joy-400" />
        <div className="flex gap-1 px-1">
          {[0, 1, 2, 3].map((w) => (
            <div key={w} className="h-2 w-2 rounded-full border border-surface-ink/20 bg-surface-snow" />
          ))}
        </div>
      </motion.div>
    </div>
  );
}
