import type { ComponentType } from 'react';
import { ShieldCheck, RotateCcw, Lock, Truck } from 'lucide-react';
import type { ProductTrustBullet } from '@repo/types';
import { cn } from '@/lib/utils';

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  'shield-check': ShieldCheck,
  'rotate-ccw': RotateCcw,
  lock: Lock,
  truck: Truck,
};

// One tint per tile so the row reads as friendly promises, not a grey list.
const TONES = [
  'bg-forest-500/10 text-forest-600',
  'bg-trust-500/10 text-trust-600',
  'bg-joy-50 text-joy-700',
  'bg-spark-500/20 text-surface-ink',
];

// Literal class names — Tailwind cannot see an interpolated `grid-cols-${n}`.
const COLS: Record<number, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-2',
  3: 'grid-cols-3',
  4: 'grid-cols-4',
};

interface ProductTrustStripProps {
  items: ProductTrustBullet[];
}

/**
 * Trust promises as small icon tiles.
 *
 * Icon on top, label underneath and allowed to wrap, so nothing is ever
 * truncated ("Genuine Pro…" was worse than no badge at all). Every tile comes
 * from the product's own trust data — nothing here is invented.
 */
export function ProductTrustStrip({ items }: ProductTrustStripProps) {
  if (!items.length) return null;
  const cols = COLS[items.length] ?? 'grid-cols-3';

  return (
    <div className={cn('grid gap-2 lg:py-4', cols)}>
      {items.map((item, i) => {
        const Icon = ICONS[item.icon] ?? ShieldCheck;
        return (
          <div
            key={item.title}
            className="flex flex-col items-center gap-1.5 rounded-xl border border-surface-ink/8 bg-white px-1.5 py-3 text-center"
            title={item.description}
          >
            <span className={cn('grid h-9 w-9 place-items-center rounded-full', TONES[i % TONES.length])}>
              <Icon className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <p className="text-xs font-semibold leading-tight text-surface-ink">{item.title}</p>
          </div>
        );
      })}
    </div>
  );
}
