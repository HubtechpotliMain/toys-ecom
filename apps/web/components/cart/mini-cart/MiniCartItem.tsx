'use client';

import { memo } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { Trash2 } from 'lucide-react';
import type { CartItem } from '@repo/types';
import { QuantityControl } from '@/components/cart/mini-cart/QuantityControl';
import { formatPrice, variantLabel } from '@/lib/format';
import { headerEaseOut, tapMotion } from '@/lib/header-motion';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface MiniCartItemProps {
  item: CartItem;
  onUpdate: (itemId: string, quantity: number) => void;
  onRemove: (itemId: string) => void;
}

export const MiniCartItem = memo(function MiniCartItem({ item, onUpdate, onRemove }: MiniCartItemProps) {
  const { product } = item;

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0 }}
      transition={{ duration: tapMotion.duration, ease: headerEaseOut }}
      className={cn(
        'group flex gap-3 rounded-friendly px-2 py-3',
        'transition-colors duration-swift hover:bg-surface-mist/60',
      )}
    >
      <Link
        href={`/products/${product.slug}`}
        className="relative h-20 w-20 shrink-0 overflow-hidden rounded-lg bg-surface-mist"
      >
        {product.thumbnailUrl ? (
          <Image src={product.thumbnailUrl} alt="" fill className="object-cover" sizes="80px" loading="lazy" unoptimized={!isOptimizableImageHost(product.thumbnailUrl)} />
        ) : null}
      </Link>

      <div className="flex min-w-0 flex-1 flex-col">
        {item.brandName ? (
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{item.brandName}</p>
        ) : null}
        <Link
          href={`/products/${product.slug}`}
          className="line-clamp-2 text-sm font-semibold text-surface-ink hover:text-joy-700"
        >
          {product.name}
        </Link>
        {Object.keys(product.attributes).length > 0 ? (
          <p className="mt-0.5 text-xs text-muted-foreground">{variantLabel(product.attributes)}</p>
        ) : null}

        <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-2">
          <QuantityControl
            quantity={item.quantity}
            maxQuantity={item.maxQuantity}
            onDecrease={() => onUpdate(item.id, Math.max(1, item.quantity - 1))}
            onIncrease={() => onUpdate(item.id, item.quantity + 1)}
          />
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-joy-700">
              {formatPrice(item.lineTotal ?? product.pricing.sellingPrice)}
            </span>
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              aria-label={`Remove ${product.name}`}
              className={cn(
                'flex h-9 w-9 items-center justify-center rounded-full text-muted-foreground',
                'transition-colors duration-swift hover:bg-surface-mist hover:text-destructive',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
              )}
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </motion.li>
  );
});
