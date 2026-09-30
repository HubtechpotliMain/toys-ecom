'use client';

import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { SearchSection } from '@/components/search/overlay/SearchSection';
import { DEFAULT_POPULAR_BRANDS } from '@/lib/search/search-constants';
import { cn } from '@/lib/utils';

interface BrandSuggestionsProps {
  onNavigate: () => void;
  activeId: string | null;
  getItemId: (href: string) => string;
}

export function BrandSuggestions({ onNavigate, activeId, getItemId }: BrandSuggestionsProps) {
  const replace = useSearchLinkReplace();
  return (
    <SearchSection title="Popular Brands">
      <div className="flex flex-wrap gap-2">
        {DEFAULT_POPULAR_BRANDS.map((brand) => {
          const id = getItemId(brand.href);
          return (
            <Link
              key={brand.href}
              href={brand.href}
              id={id}
              onClick={onNavigate}
              replace={replace}
              className={cn(
                'rounded-full border border-border/60 bg-surface-snow px-4 py-2 text-sm font-medium',
                'transition-[transform,border-color] duration-swift hover:-translate-y-0.5 hover:border-joy-300',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                activeId === id && 'border-joy-400 bg-joy-50 text-joy-800',
              )}
            >
              {brand.label}
            </Link>
          );
        })}
      </div>
    </SearchSection>
  );
}
