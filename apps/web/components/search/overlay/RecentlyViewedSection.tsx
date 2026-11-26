'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import type { CardView } from '@repo/types';
import { EmptyOption, SearchSection } from '@/components/search/overlay/SearchSection';
import { formatPrice } from '@/lib/format';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface RecentlyViewedSectionProps {
  products: CardView[];
  onNavigate: () => void;
  activeId: string | null;
  getItemId: (id: string) => string;
}

export function RecentlyViewedSection({
  products,
  onNavigate,
  activeId,
  getItemId,
}: RecentlyViewedSectionProps) {
  const replace = useSearchLinkReplace();
  if (products.length === 0) return null;

  return (
    <SearchSection title="Recently Viewed">
      <ul role="presentation" className="space-y-1">
        {products.map((product) => {
          const id = getItemId(product.id);
          return (
            <li key={product.id} role="presentation">
              <EmptyOption id={id} active={activeId === id}>
              <Link
                href={`/products/${product.slug}`}
                tabIndex={-1}
                onClick={onNavigate}
                replace={replace}
                className={cn(
                  'flex items-center gap-3 rounded-friendly px-2 py-2',
                  'transition-[transform,background-color] duration-swift hover:-translate-y-0.5 hover:bg-surface-mist',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                  activeId === id && 'bg-joy-50',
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
                  <p className="truncate text-sm font-semibold text-surface-ink">{product.name}</p>
                  <p className="text-sm text-joy-700">
                    {formatPrice(product.pricing.sellingPrice)}
                  </p>
                </div>
              </Link>
              </EmptyOption>
            </li>
          );
        })}
      </ul>
    </SearchSection>
  );
}
