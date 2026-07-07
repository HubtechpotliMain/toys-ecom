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

export function ProductTrustStrip({ items }: ProductTrustStripProps) {
  return (
    <div className="grid grid-cols-2 gap-4 rounded-xl border bg-card p-4 sm:grid-cols-4">
      {items.map((item) => {
        const Icon = ICONS[item.icon] ?? ShieldCheck;
        return (
          <div key={item.title} className="flex gap-3 text-sm">
            <Icon className="h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div>
              <p className="font-medium">{item.title}</p>
              <p className="text-xs text-muted-foreground">{item.description}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}
