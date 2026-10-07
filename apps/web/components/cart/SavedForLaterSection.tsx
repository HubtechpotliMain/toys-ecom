'use client';

import Link from 'next/link';
import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { Button } from '@repo/ui/button';
import type { SavedCartItem } from '@repo/types';
import { formatPrice, variantLabel } from '@/lib/format';
import { isOptimizableImageHost } from '@/lib/image-utils';
import { Section } from '@/components/checkout/CheckoutUI';

/**
 * Saved for later, on the cart's own section system.
 *
 * It used to draw a second bordered, rounded list of its own directly beneath
 * the items band — two different container treatments stacked on one column.
 * Now it is the same band with the same hairline rows, just quieter: these are
 * items the shopper has explicitly set aside, so they should read as secondary
 * to the cart above them, not compete with it.
 *
 * Behaviour is unchanged — `onRestore` and `onRemove` are the cart's own.
 */

interface SavedForLaterSectionProps {
  items: SavedCartItem[];
  onRestore: (savedId: string) => void;
  onRemove: (savedId: string) => void;
}

export function SavedForLaterSection({ items, onRestore, onRemove }: SavedForLaterSectionProps) {
  if (!items.length) return null;

  return (
    <Section title={`Saved for later (${items.length})`} flush>
      <ul className="divide-y divide-border/70">
        {items.map((item) => {
          const { product } = item;
          const variant =
            Object.keys(product.attributes).length > 0 ? variantLabel(product.attributes) : null;

          return (
            <li key={item.id} className="flex gap-3 px-4 py-3.5">
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-button bg-surface-mist">
                {product.thumbnailUrl ? (
                  <Image
                    src={product.thumbnailUrl}
                    alt=""
                    fill
                    className="object-cover"
                    sizes="64px"
                    unoptimized={!isOptimizableImageHost(product.thumbnailUrl)}
                  />
                ) : (
                  <ImageOff
                    className="absolute inset-0 m-auto h-4 w-4 text-surface-ink-muted"
                    aria-hidden
                  />
                )}
              </div>

              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <Link
                  href={`/products/${product.slug}`}
                  className="line-clamp-2 text-[14px] font-medium leading-snug text-surface-ink hover:text-joy-700"
                >
                  {product.name}
                </Link>
                {variant ? (
                  <p className="text-[13px] text-surface-ink-muted">{variant}</p>
                ) : null}
                <p className="text-[14px] font-semibold tabular-nums text-surface-ink">
                  {formatPrice(product.pricing.sellingPrice)}
                </p>

                <div className="mt-1 flex flex-wrap items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => onRestore(item.id)}
                    className="h-11 px-3 text-[13px] font-semibold"
                  >
                    Move to cart
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() => onRemove(item.id)}
                    className="h-11 px-3 text-[13px] text-surface-ink-muted"
                  >
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}
