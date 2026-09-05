'use client';

import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import type { Cart } from '@repo/types';
import { formatPrice, variantLabel } from '@/lib/format';
import { isOptimizableImageHost } from '@/lib/image-utils';

/**
 * Compact, read-only list of what is being bought, shown on the review step
 * so the shopper sees the items next to the pay button (on phones the order
 * summary sidebar renders below the fold).
 */
export function CheckoutReviewItems({ cart }: { cart: Cart }) {
  if (!cart.items.length) return null;
  return (
    <ul className="divide-y divide-border/60" aria-label="Items in this order">
      {cart.items.map((item) => {
        const { product } = item;
        const variant = Object.keys(product.attributes).length > 0 ? variantLabel(product.attributes) : null;
        return (
          <li key={item.id} className="flex items-center gap-3 py-3">
            <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-button bg-surface-mist">
              {product.thumbnailUrl ? (
                <Image
                  src={product.thumbnailUrl}
                  alt=""
                  fill
                  className="object-cover"
                  sizes="56px"
                  unoptimized={!isOptimizableImageHost(product.thumbnailUrl)}
                />
              ) : (
                <ImageOff className="absolute inset-0 m-auto h-4 w-4 text-muted-foreground" aria-hidden />
              )}
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1 text-[11px] font-semibold text-background">
                {item.quantity}
              </span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="line-clamp-2 text-sm font-medium leading-snug">{product.name}</p>
              {variant ? <p className="text-xs text-muted-foreground">{variant}</p> : null}
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums">{formatPrice(item.lineTotal)}</span>
          </li>
        );
      })}
    </ul>
  );
}
