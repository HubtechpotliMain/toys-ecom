'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { ArrowRight, LayoutGrid, Search, Tag } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import type { SearchNavItem } from '@/lib/search/search-types';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface ResultCardProps {
  item: SearchNavItem;
  isActive: boolean;
  onSelect: () => void;
}

export function ResultCard({ item, isActive, onSelect }: ResultCardProps) {
  const replace = useSearchLinkReplace();
  if (item.type === 'product' && item.product) {
    const product = item.product;
    const { sellingPrice, mrp } = product.pricing;
    const showMrp = mrp != null && Number(mrp) > Number(sellingPrice);
    return (
      <Link
        href={item.href}
        onClick={onSelect}
        replace={replace}
        // Focus stays in the search box; keyboard selection is via the input.
        tabIndex={-1}
        className={cn(
          'flex items-center gap-3 rounded-friendly px-2 py-2',
          'transition-[transform,background-color] duration-swift hover:-translate-y-0.5 hover:bg-surface-mist',
          'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
          isActive && 'bg-joy-50 ring-1 ring-joy-200',
        )}
      >
        <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-surface-mist">
          {product.thumbnailUrl ? (
            <Image
              src={product.thumbnailUrl}
              alt=""
              fill
              className="object-cover"
              sizes="56px"
              loading="lazy"
              unoptimized={!isOptimizableImageHost(product.thumbnailUrl)}
            />
          ) : null}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-2">
            <p className="line-clamp-2 text-sm font-semibold text-surface-ink">{product.name}</p>
            {item.badge === 'bestseller' ? (
              <span className="shrink-0 rounded-full bg-spark-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-spark-700">
                Bestseller
              </span>
            ) : null}
          </div>
          {item.subtitle ? <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.subtitle}</p> : null}
          <p className="mt-1 flex items-baseline gap-2 text-sm">
            <span className="font-bold text-joy-700">{formatPrice(sellingPrice)}</span>
            {showMrp ? (
              <span className="text-xs text-muted-foreground line-through">
                <span className="sr-only">MRP </span>
                {formatPrice(mrp!)}
              </span>
            ) : null}
            {'inStock' in product && product.inStock === false ? (
              <span className="text-xs font-medium text-muted-foreground">Out of stock</span>
            ) : null}
          </p>
        </div>
      </Link>
    );
  }

  const Icon = item.type === 'suggestion' || item.type === 'history' || item.type === 'trending'
    ? Search
    : item.type === 'collection'
      ? LayoutGrid
      : item.type === 'brand'
        ? Tag
        : null;

  return (
    <Link
      href={item.href}
      onClick={onSelect}
      replace={replace}
      tabIndex={-1}
      className={cn(
        'flex min-h-10 items-center justify-between gap-2 rounded-button px-3 py-2',
        'text-[15px] font-medium text-surface-ink transition-[transform,background-color] duration-swift',
        'hover:-translate-y-0.5 hover:bg-surface-mist hover:text-joy-700',
        'motion-reduce:transition-none motion-reduce:hover:translate-y-0',
        isActive && 'bg-joy-50 text-joy-800',
      )}
    >
      <span className="flex min-w-0 items-center gap-2.5">
        {Icon ? <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden /> : null}
        <span className="truncate">{item.label}</span>
        {item.subtitle ? <span className="shrink-0 text-xs font-normal text-muted-foreground">{item.subtitle}</span> : null}
      </span>
      <ArrowRight className="h-4 w-4 shrink-0 opacity-40" aria-hidden />
    </Link>
  );
}
