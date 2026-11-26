'use client';

import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { EmptyOption, SearchSection } from '@/components/search/overlay/SearchSection';
import { SEARCH_PASSIONS } from '@/lib/search/search-constants';
import { cn } from '@/lib/utils';

interface SearchShopByPassionProps {
  onNavigate: () => void;
  activeId: string | null;
  getItemId: (href: string) => string;
}

export function SearchShopByPassion({ onNavigate, activeId, getItemId }: SearchShopByPassionProps) {
  const replace = useSearchLinkReplace();
  return (
    <SearchSection title="Shop by Passion">
      <div className="grid gap-2 sm:grid-cols-2">
        {SEARCH_PASSIONS.map((passion) => {
          const id = getItemId(passion.href);
          return (
            <EmptyOption key={passion.href} id={id} active={activeId === id}>
            <Link
              href={passion.href}
              tabIndex={-1}
              onClick={onNavigate}
              replace={replace}
              className={cn(
                'flex min-h-11 items-center gap-2 rounded-friendly border border-border/40 px-4 py-2.5',
                'text-[15px] font-medium text-surface-ink transition-[transform,box-shadow] duration-swift',
                'hover:-translate-y-0.5 hover:border-joy-300 hover:shadow-soft',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                activeId === id && 'border-joy-400 bg-joy-50',
              )}
            >
              <span aria-hidden>{passion.emoji}</span>
              {passion.label}
            </Link>
            </EmptyOption>
          );
        })}
      </div>
    </SearchSection>
  );
}
