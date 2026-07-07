import Image from 'next/image';
import type { BoxContentItem } from '@repo/types';

interface ProductWhatsInBoxProps {
  items: BoxContentItem[];
}

export function ProductWhatsInBox({ items }: ProductWhatsInBoxProps) {
  if (!items.length) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">What&apos;s in the box</h2>
      <ul className="grid gap-3 sm:grid-cols-2">
        {items.map((item) => (
          <li key={item.name} className="flex items-center gap-3 rounded-lg border bg-card p-3">
            {item.imageUrl ? (
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md bg-muted">
                <Image src={item.imageUrl} alt="" fill className="object-cover" sizes="48px" />
              </div>
            ) : (
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-medium">
                {item.quantity ?? 1}×
              </div>
            )}
            <span className="text-sm">
              {item.name}
              {item.quantity && item.quantity > 1 ? ` (×${item.quantity})` : ''}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
