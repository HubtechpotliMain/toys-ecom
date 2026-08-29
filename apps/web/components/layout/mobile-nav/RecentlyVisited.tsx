'use client';

import Link from 'next/link';
import Image from 'next/image';
import { motion } from 'framer-motion';
import { mobileNavFade } from '@/components/layout/mobile-nav/MobileNavMotion';
import { formatPrice } from '@/lib/format';
import type { CardView } from '@repo/types';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface RecentlyVisitedProps {
  products: CardView[];
  onNavigate: () => void;
}

export function RecentlyVisited({ products, onNavigate }: RecentlyVisitedProps) {
  if (products.length === 0) return null;

  return (
    <motion.section
      initial={mobileNavFade.initial}
      animate={mobileNavFade.animate}
      className="border-t border-border/30 px-4 py-5"
      aria-label="Recently visited"
    >
      <h3 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
        Recently Visited
      </h3>
      <ul className="mt-3 space-y-1">
        {products.slice(0, 4).map((product) => (
          <li key={product.id}>
            <Link
              href={`/products/${product.slug}`}
              onClick={onNavigate}
              className={cn(
                'flex items-center gap-3 rounded-friendly px-2 py-2',
                'transition-colors duration-swift hover:bg-surface-mist',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
              )}
            >
              <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-mist">
                {product.thumbnailUrl ? (
                  <Image src={product.thumbnailUrl} alt="" fill className="object-cover" sizes="48px" loading="lazy" unoptimized={!isOptimizableImageHost(product.thumbnailUrl)} />
                ) : null}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-surface-ink">{product.name}</p>
                <p className="text-xs text-joy-700">{formatPrice(product.pricing.sellingPrice)}</p>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </motion.section>
  );
}
