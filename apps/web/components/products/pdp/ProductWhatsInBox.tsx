import Image from 'next/image';
import type { BoxContentItem } from '@repo/types';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface ProductWhatsInBoxProps {
  items: BoxContentItem[];
}

/**
 * A packing list, rendered as a packing list.
 *
 * A single-item box previously got a full-width bordered container wrapping one
 * line of text — the most conspicuous "everything is a card" moment on the
 * page. Rows now carry a quantity and a name, with a divider doing the work a
 * border used to.
 */
export function ProductWhatsInBox({ items }: ProductWhatsInBoxProps) {
  if (!items.length) return null;
  return (
    <section className="space-y-4">
      <h2 className="font-display text-lg font-bold text-surface-ink md:text-xl">What&apos;s in the box</h2>
      <ul className="divide-y divide-surface-ink/8 border-t border-surface-ink/8 sm:max-w-xl">
        {items.map((item) => (
          <li key={item.name} className="flex items-center gap-3 py-3">
            {item.imageUrl ? (
              <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded bg-surface-mist">
                <Image
                  src={item.imageUrl}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="40px"
                  unoptimized={!isOptimizableImageHost(item.imageUrl)}
                />
              </div>
            ) : null}
            <span className="w-8 shrink-0 text-sm font-semibold tabular-nums text-surface-ink-muted">
              {item.quantity ?? 1}×
            </span>
            <span className="min-w-0 text-sm text-surface-ink">{item.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
