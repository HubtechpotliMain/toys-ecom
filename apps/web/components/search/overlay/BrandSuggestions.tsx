'use client';

import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { EmptyOption, SearchSection } from '@/components/search/overlay/SearchSection';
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
            <EmptyOption key={brand.href} id={id} active={activeId === id}>
            <Link
              href={brand.href}
              tabIndex={-1}
              onClick={onNavigate}
              replace={replace}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border border-border/60 bg-surface-snow px-4 text-sm font-medium',
                'transition-[transform,border-color] duration-swift hover:-translate-y-0.5 hover:border-joy-300',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                activeId === id && 'border-joy-400 bg-joy-50 text-joy-800',
              )}
            >
              {brand.label}
            </Link>
            </EmptyOption>
          );
        })}
      </div>
    </SearchSection>
  );
}
