import Image from 'next/image';
import type { BoxContentItem } from '@repo/types';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface ProductWhatsInBoxProps {
  items: BoxContentItem[];
}

export function ProductWhatsInBox({ items }: ProductWhatsInBoxProps) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="font-display text-lg font-bold text-surface-ink">What&apos;s in the box</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.name} className="flex items-center gap-3 border border-surface-ink/10 p-3">
            {item.imageUrl ? (
              <div className="relative h-12 w-12 shrink-0 overflow-hidden bg-surface-mist">
                <Image src={item.imageUrl} alt="" fill className="object-cover" sizes="48px" unoptimized={!isOptimizableImageHost(item.imageUrl)} />
              </div>
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center bg-surface-mist text-xs font-medium text-surface-ink-muted">
                {item.quantity ?? 1}×
              </div>
            )}
            <span className="text-sm text-surface-ink">
              {item.name}
              {item.quantity && item.quantity > 1 ? ` (×${item.quantity})` : ''}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
