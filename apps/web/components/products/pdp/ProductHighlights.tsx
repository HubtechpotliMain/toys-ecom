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
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">Highlights</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {items.map((item, i) => (
          <motion.div
            key={item.title}
            {...(reducedMotion ? {} : fadeSlideIn)}
            transition={{ delay: i * 0.05 }}
            className="rounded-xl border bg-gradient-to-br from-card to-muted/30 p-4"
          >
            <p className="font-medium">{item.title}</p>
            <p className="mt-1 text-sm text-muted-foreground">{item.description}</p>
          </motion.div>
        ))}
      </div>
    </section>
  );
}
