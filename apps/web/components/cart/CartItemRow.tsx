'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Minus, Plus, Trash2, Bookmark, ImageOff } from 'lucide-react';
import type { CartItem } from '@repo/types';
import { formatPrice, variantLabel, calculateDiscount, parseMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface CartItemRowProps {
  item: CartItem;
  onUpdate: (itemId: string, quantity: number) => void;
  onRemove: (itemId: string) => void;
  onSaveForLater?: (itemId: string) => void;
  compact?: boolean;
}

/**
 * One cart line.
 *
 * Layout: image | name / variant / stock / price | stepper + actions.
 * On phones the stepper and the actions share one row under the price so the
 * whole line fits without wrapping; on wider screens remove moves to the top
 * right. The quantity stepper is a single segmented control (44 px tall on
 * touch devices) rather than two floating icon buttons, so the number reads
 * as one unit with its controls.
 */
export function CartItemRow({ item, onUpdate, onRemove, onSaveForLater, compact = false }: CartItemRowProps) {
  const { product } = item;
  const discount = calculateDiscount(product.pricing.sellingPrice, product.pricing.compareAtPrice);
  const atMax = item.quantity >= item.maxQuantity;
  const atMin = item.quantity <= 1;
  const unit = parseMoney(product.pricing.sellingPrice);
  const line = item.lineTotal ? parseMoney(item.lineTotal) : unit * item.quantity;
  const outOfStock = !product.inventory.inStock;
  const variant = Object.keys(product.attributes).length > 0 ? variantLabel(product.attributes) : null;
  const removeLabel = `Remove ${product.name}`;
  const iconBtn =
    'inline-flex items-center justify-center rounded-button text-muted-foreground transition-colors hover:bg-surface-mist focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <article className={cn('flex gap-3 py-4 sm:gap-4', compact && 'py-3')} aria-label={product.name}>
      <Link
        href={`/products/${product.slug}`}
        className={cn(
          'relative shrink-0 overflow-hidden rounded-friendly bg-surface-mist',
          compact ? 'h-20 w-20' : 'h-24 w-24 sm:h-28 sm:w-28',
        )}
      >
        {product.thumbnailUrl ? (
          <Image
            src={product.thumbnailUrl}
            alt=""
            fill
            className={cn('object-cover', outOfStock && 'opacity-60')}
            sizes="112px"
            unoptimized={!isOptimizableImageHost(product.thumbnailUrl)}
          />
        ) : (
          <div className="flex h-full items-center justify-center text-muted-foreground" aria-hidden>
            <ImageOff className="h-5 w-5" />
          </div>
        )}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            {item.brandName ? (
              <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.brandName}</p>
            ) : null}
            <Link
              href={`/products/${product.slug}`}
              className="line-clamp-2 text-sm font-medium leading-snug text-foreground hover:text-primary sm:text-base"
            >
              {product.name}
            </Link>
            {variant ? <p className="mt-0.5 text-xs text-muted-foreground">{variant}</p> : null}
          </div>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className={cn(iconBtn, 'hidden h-9 w-9 shrink-0 hover:text-destructive sm:inline-flex')}
            aria-label={removeLabel}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
          </button>
        </div>

        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
          <span className="text-base font-semibold text-foreground">{formatPrice(line)}</span>
          {product.pricing.compareAtPrice && discount ? (
            <>
              <span className="text-xs text-muted-foreground line-through">
                {formatPrice(parseMoney(product.pricing.compareAtPrice) * item.quantity)}
              </span>
              <span className="text-xs font-semibold text-joy-700">{discount}% off</span>
            </>
          ) : null}
          {item.quantity > 1 ? (
            <span className="text-xs text-muted-foreground">({formatPrice(unit)} each)</span>
          ) : null}
        </div>

        {outOfStock ? (
          <p className="text-xs font-medium text-destructive">Out of stock. Remove it or save it for later.</p>
        ) : item.lowStock ? (
          <p className="text-xs font-medium text-warning">Only {product.inventory.quantity} left</p>
        ) : null}

        <div className="mt-auto flex items-center justify-between gap-2 pt-2">
          <div
            className="inline-flex h-11 items-stretch overflow-hidden rounded-button border border-border bg-surface-snow sm:h-9"
            role="group"
            aria-label={`Quantity for ${product.name}`}
          >
            <button
              type="button"
              className="w-11 text-foreground transition-colors hover:bg-surface-mist disabled:text-muted-foreground/50 disabled:hover:bg-transparent sm:w-9"
              onClick={() => onUpdate(item.id, Math.max(1, item.quantity - 1))}
              disabled={atMin || outOfStock}
              aria-label="Decrease quantity"
            >
              <Minus className="mx-auto h-3.5 w-3.5" aria-hidden />
            </button>
            <span
              className="flex min-w-10 items-center justify-center border-x border-border px-2 text-sm font-semibold tabular-nums"
              aria-live="polite"
            >
              {item.quantity}
            </span>
            <button
              type="button"
              className="w-11 text-foreground transition-colors hover:bg-surface-mist disabled:text-muted-foreground/50 disabled:hover:bg-transparent sm:w-9"
              onClick={() => onUpdate(item.id, item.quantity + 1)}
              disabled={atMax || outOfStock}
              aria-label={atMax ? 'Maximum quantity reached' : 'Increase quantity'}
            >
              <Plus className="mx-auto h-3.5 w-3.5" aria-hidden />
            </button>
          </div>

          <div className="flex items-center gap-1">
            {onSaveForLater ? (
              <button
                type="button"
                onClick={() => onSaveForLater(item.id)}
                className={cn(iconBtn, 'h-11 gap-1.5 px-2.5 text-xs font-medium hover:text-foreground sm:h-9')}
              >
                <Bookmark className="h-3.5 w-3.5" aria-hidden />
                <span className="hidden min-[360px]:inline">Save for later</span>
                <span className="min-[360px]:hidden">Save</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className={cn(iconBtn, 'h-11 w-11 hover:text-destructive sm:hidden')}
              aria-label={removeLabel}
            >
              <Trash2 className="h-4 w-4" aria-hidden />
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
