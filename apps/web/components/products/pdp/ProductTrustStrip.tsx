import type { ComponentType } from 'react';
import { ShieldCheck, RotateCcw, Lock, Truck } from 'lucide-react';
import type { ProductTrustBullet } from '@repo/types';

const ICONS: Record<string, ComponentType<{ className?: string }>> = {
  'shield-check': ShieldCheck,
  'rotate-ccw': RotateCcw,
  lock: Lock,
  truck: Truck,
};

interface ProductTrustStripProps {
  items: ProductTrustBullet[];
}

/** Compact horizontal strip — not four separate cards */
export function ProductTrustStrip({ items }: ProductTrustStripProps) {
  return (
    // Two columns at every width. A four-across strip clipped the labels
    // ("Genuine Pro…", "Secure Pay…") in the narrow buy-box column, and a
    // truncated trust signal is worse than no trust signal.
    <div className="grid grid-cols-2 gap-x-4 gap-y-3 py-4">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? ShieldCheck;
        return (
          <div key={item.title} className="flex items-start gap-2 text-sm" title={item.description}>
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-forest-600" aria-hidden />
            <p className="font-medium leading-snug text-surface-ink">{item.title}</p>
          </div>
        );
      })}
    </div>
  );
}
