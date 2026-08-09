'use client';

import type { BannerItemDto, BannerLayout } from '@repo/types';
import { BannerCard } from './BannerCard';
import { cn } from '@/lib/utils';

interface BannerGridProps {
  items: BannerItemDto[];
  layout: BannerLayout | string;
  priorityFirst?: boolean;
  className?: string;
}

function columnsFor(layout: string): number {
  if (layout === 'two_column') return 2;
  if (layout === 'three_column') return 3;
  if (layout === 'four_grid') return 4;
  return 2;
}

export function BannerGrid({ items, layout, priorityFirst = false, className }: BannerGridProps) {
  if (items.length === 0) return null;

  if (layout === 'masonry') {
    return (
      <div
        className={cn(
          'w-full min-w-0 max-w-full columns-1 gap-3 sm:columns-2 lg:columns-3',
          className,
        )}
      >
        {items.map((item, i) => (
          <div key={item.id} className="mb-3 min-w-0 max-w-full break-inside-avoid">
            <BannerCard
              item={item}
              priority={priorityFirst && i === 0}
              aspectClassName="aspect-auto min-h-[12rem]"
            />
          </div>
        ))}
      </div>
    );
  }

  const cols = columnsFor(layout);
  return (
    <div
      className={cn(
        'grid w-full min-w-0 max-w-full gap-3',
        cols === 2 && 'grid-cols-1 md:grid-cols-2',
        cols === 3 && 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        cols === 4 && 'grid-cols-2 lg:grid-cols-4',
        className,
      )}
    >
      {items.map((item, i) => (
        <div key={item.id} className="min-w-0 max-w-full">
          <BannerCard
            item={item}
            priority={priorityFirst && i === 0}
            aspectClassName="aspect-[4/3] md:aspect-[16/10]"
          />
        </div>
      ))}
    </div>
  );
}
