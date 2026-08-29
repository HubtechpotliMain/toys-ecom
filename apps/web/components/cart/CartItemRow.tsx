'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Button } from '@repo/ui/button';
import { Badge } from '@repo/ui/badge';
import { Minus, Plus, Trash2, Bookmark } from 'lucide-react';
import type { CartItem } from '@repo/types';
import { formatPrice, variantLabel, calculateDiscount } from '@/lib/format';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface CartItemRowProps {
  item: CartItem;
  onUpdate: (itemId: string, quantity: number) => void;
  onRemove: (itemId: string) => void;
  onSaveForLater?: (itemId: string) => void;
  compact?: boolean;
}

export function CartItemRow({ item, onUpdate, onRemove, onSaveForLater, compact = false }: CartItemRowProps) {
  const { product } = item;
  const discount = calculateDiscount(
    product.pricing.sellingPrice,
    product.pricing.compareAtPrice,
  );
  const atMax = item.quantity >= item.maxQuantity;

  return (
    <div className={cn('flex gap-4 border-b py-4 last:border-0', compact && 'py-3')}>
      <Link
        href={`/products/${product.slug}`}
        className="relative h-24 w-24 shrink-0 overflow-hidden rounded-md bg-muted"
      >
        {product.thumbnailUrl ? (
          <Image src={product.thumbnailUrl} alt={product.name} fill className="object-cover" sizes="96px" unoptimized={!isOptimizableImageHost(product.thumbnailUrl)} />
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-muted-foreground">No img</div>
        )}
      </Link>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <Link href={`/products/${product.slug}`} className="font-medium hover:text-primary">
            {product.name}
          </Link>
          {!product.inventory.inStock && (
            <Badge variant="destructive" className="text-xs">
              Out of stock
            </Badge>
          )}
          {product.inventory.inStock && item.lowStock && (
            <Badge variant="secondary" className="text-xs">
              Only {product.inventory.quantity} left
            </Badge>
          )}
        </div>
        {Object.keys(product.attributes).length > 0 && (
          <p className="text-sm text-muted-foreground">{variantLabel(product.attributes)}</p>
        )}
        <div className="mt-1 flex flex-wrap items-baseline gap-2">
          <span className="font-semibold">{formatPrice(item.lineTotal ?? product.pricing.sellingPrice)}</span>
          {product.pricing.compareAtPrice && discount && (
            <>
              <span className="text-sm text-muted-foreground line-through">
                {formatPrice(product.pricing.compareAtPrice)}
              </span>
              <span className="text-xs font-medium text-joy-700">-{discount}%</span>
            </>
          )}
        </div>
        <div className="mt-auto flex flex-wrap items-center gap-2 pt-2">
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 min-h-[44px] min-w-[44px] sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
            onClick={() => onUpdate(item.id, Math.max(1, item.quantity - 1))}
            aria-label="Decrease quantity"
          >
            <Minus className="h-3 w-3" />
          </Button>
          <span className="w-8 text-center text-sm" aria-live="polite">
            {item.quantity}
          </span>
          <Button
            variant="outline"
            size="icon"
            className="h-9 w-9 min-h-[44px] min-w-[44px] sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
            disabled={atMax}
            onClick={() => onUpdate(item.id, item.quantity + 1)}
            aria-label="Increase quantity"
          >
            <Plus className="h-3 w-3" />
          </Button>
          {onSaveForLater && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="gap-1 text-xs"
              onClick={() => onSaveForLater(item.id)}
            >
              <Bookmark className="h-3.5 w-3.5" />
              Save
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="ml-auto h-9 w-9 min-h-[44px] min-w-[44px] text-destructive sm:h-8 sm:w-8 sm:min-h-0 sm:min-w-0"
            onClick={() => onRemove(item.id)}
            aria-label="Remove item"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
