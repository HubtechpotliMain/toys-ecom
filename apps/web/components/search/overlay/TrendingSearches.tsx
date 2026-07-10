'use client';

import { SearchSection } from '@/components/search/overlay/SearchSection';
import { cn } from '@/lib/utils';

interface TrendingSearchesProps {
  items: string[];
  activeId: string | null;
  onSelect: (query: string) => void;
  getItemId: (query: string) => string;
}

export function TrendingSearches({ items, activeId, onSelect, getItemId }: TrendingSearchesProps) {
  if (items.length === 0) return null;

  return (
    <SearchSection title="Trending Searches">
      <div className="flex flex-wrap gap-2">
        {items.map((term) => {
          const id = getItemId(term);
          return (
            <button
              key={term}
              type="button"
              id={id}
              onClick={() => onSelect(term)}
              className={cn(
                'rounded-full border border-border/60 bg-surface-snow px-4 py-2 text-sm font-medium',
                'transition-[transform,box-shadow,border-color] duration-swift',
                'hover:-translate-y-0.5 hover:border-joy-300 hover:shadow-soft',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                activeId === id && 'border-joy-400 bg-joy-50 text-joy-800 shadow-soft',
              )}
            >
              {term}
            </button>
          );
        })}
      </div>
    </SearchSection>
  );
}
