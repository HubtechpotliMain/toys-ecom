'use client';

import { motion } from 'framer-motion';
import { Truck } from 'lucide-react';
import { usePrefersReducedMotion } from '@repo/ui/motion';
import { formatPrice, parseMoney } from '@/lib/format';
import type { CartTotals } from '@repo/types';
import { cn } from '@/lib/utils';

interface FreeShippingBarProps {
  subtotal: string;
  totals?: CartTotals | null;
  className?: string;
}

export function FreeShippingBar({ subtotal, totals, className }: FreeShippingBarProps) {
  const reducedMotion = usePrefersReducedMotion();
  const threshold = totals?.freeShippingThreshold ?? null;
  const amountToFree = totals?.amountToFreeShipping ?? null;
  // The API totals carry the authoritative merchandise value. `subtotal` is
  // retained only for older cart responses during a rolling deployment.
  const sub = parseMoney(totals?.subtotal ?? subtotal);

  if (threshold == null) return null;

  const progress = Math.min(100, (sub / threshold) * 100);
  const qualified = amountToFree != null ? amountToFree <= 0 : sub >= threshold;

  return (
    <div className={cn('space-y-2 rounded-friendly bg-surface-mist/80 p-3', className)} role="status" aria-live="polite">
      <div className="flex items-center gap-2 text-sm">
        <Truck className="h-4 w-4 text-joy-700" aria-hidden />
        {qualified ? (
          <span className="font-medium text-joy-800">You&apos;re getting FREE delivery!</span>
        ) : (
          <span>
            Add <strong>{formatPrice(amountToFree ?? threshold - sub)}</strong> more for FREE delivery
          </span>
        )}
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-muted">
        <motion.div
          className="h-full rounded-full bg-joy-600"
          initial={reducedMotion ? false : { width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={reducedMotion ? { duration: 0 } : { duration: 0.4, ease: 'easeOut' }}
        />
      </div>
    </div>
  );
}
