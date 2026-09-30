'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { ArrowRight } from 'lucide-react';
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
    return (
      <Link
        href={item.href}
        onClick={onSelect}
        replace={replace}
        className={cn(
          'flex items-center gap-3 rounded-friendly px-2 py-2',
          'transition-[transform,background-color] duration-swift hover:-translate-y-0.5 hover:bg-surface-mist',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
          isActive && 'bg-joy-50 ring-1 ring-joy-200',
        )}
      >
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-surface-mist">
          {product.thumbnailUrl ? (
            <Image
              src={product.thumbnailUrl}
              alt=""
              fill
              className="object-cover"
              sizes="64px"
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
          {product.brand?.name ? (
            <p className="mt-0.5 text-xs text-muted-foreground">{product.brand.name}</p>
          ) : null}
          <p className="mt-1 text-sm font-bold text-joy-700">
            {formatPrice(product.pricing.sellingPrice)}
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link
      href={item.href}
      onClick={onSelect}
      replace={replace}
      className={cn(
        'flex min-h-10 items-center justify-between gap-2 rounded-button px-3 py-2',
        'text-[15px] font-medium text-surface-ink transition-[transform,background-color] duration-swift',
        'hover:-translate-y-0.5 hover:bg-surface-mist hover:text-joy-700',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
        isActive && 'bg-joy-50 text-joy-800',
      )}
    >
      <span className="truncate">{item.label}</span>
      <ArrowRight className="h-4 w-4 shrink-0 opacity-40" aria-hidden />
    </Link>
  );
}
