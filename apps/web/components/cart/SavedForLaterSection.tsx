'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@repo/ui/button';
import type { SavedCartItem } from '@repo/types';
import { formatPrice, variantLabel } from '@/lib/format';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface SavedForLaterSectionProps {
  items: SavedCartItem[];
  onRestore: (savedId: string) => void;
  onRemove: (savedId: string) => void;
}

export function SavedForLaterSection({ items, onRestore, onRemove }: SavedForLaterSectionProps) {
  if (!items.length) return null;

  return (
    <section className="mt-8" aria-labelledby="saved-for-later-heading">
      <h2 id="saved-for-later-heading" className="mb-4 text-lg font-semibold">
        Saved for later ({items.length})
      </h2>
      <ul className="divide-y rounded-friendly border">
        {items.map((item) => {
          const { product } = item;
          return (
            <li key={item.id} className="flex gap-4 p-4">
              <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-md bg-muted">
                {product.thumbnailUrl ? (
                  <Image src={product.thumbnailUrl} alt={product.name} fill className="object-cover" sizes="80px" unoptimized={!isOptimizableImageHost(product.thumbnailUrl)} />
                ) : null}
              </div>
              <div className="flex min-w-0 flex-1 flex-col gap-2">
                <Link href={`/products/${product.slug}`} className="font-medium hover:text-primary">
                  {product.name}
                </Link>
                {Object.keys(product.attributes).length > 0 && (
                  <p className="text-xs text-muted-foreground">{variantLabel(product.attributes)}</p>
                )}
                <p className="text-sm font-semibold">{formatPrice(product.pricing.sellingPrice)}</p>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" size="sm" variant="outline" onClick={() => onRestore(item.id)}>
                    Move to cart
                  </Button>
                  <Button type="button" size="sm" variant="ghost" onClick={() => onRemove(item.id)}>
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
