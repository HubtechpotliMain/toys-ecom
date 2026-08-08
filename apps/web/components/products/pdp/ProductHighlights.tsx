'use client';

import { motion } from 'framer-motion';
import { fadeSlideIn, usePrefersReducedMotion } from '@repo/ui/motion';
import type { PdpContent } from '@repo/types';

interface ProductHighlightsProps {
  items: NonNullable<PdpContent['highlights']>;
}

export function ProductHighlights({ items }: ProductHighlightsProps) {
  const reducedMotion = usePrefersReducedMotion();
  if (!items?.length) return null;

  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink">Highlights</h2>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {items.map((item, i) => (
          <motion.div
            key={item.title}
            {...(reducedMotion ? {} : fadeSlideIn)}
            transition={{ delay: i * 0.05 }}
            className="flex gap-3"
          >
            <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-spark-500" aria-hidden />
            <div>
              <p className="font-medium text-surface-ink">{item.title}</p>
              <p className="mt-0.5 text-sm text-surface-ink-muted">{item.description}</p>
            </div>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
