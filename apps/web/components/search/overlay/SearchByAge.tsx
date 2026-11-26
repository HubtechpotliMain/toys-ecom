'use client';

import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { EmptyOption, SearchSection } from '@/components/search/overlay/SearchSection';
import { AGE_BANDS } from '@/lib/navigation';
import { cn } from '@/lib/utils';

interface SearchByAgeProps {
  onNavigate: () => void;
  activeId: string | null;
  getItemId: (href: string) => string;
}

export function SearchByAge({ onNavigate, activeId, getItemId }: SearchByAgeProps) {
  const replace = useSearchLinkReplace();
  return (
    <SearchSection title="Search by Age">
      <div className="flex flex-wrap gap-2">
        {AGE_BANDS.map((age) => {
          const id = getItemId(age.href);
          return (
            <EmptyOption key={age.href} id={id} active={activeId === id}>
            <Link
              href={age.href}
              tabIndex={-1}
              onClick={onNavigate}
              replace={replace}
              className={cn(
                'inline-flex min-h-11 items-center rounded-full border border-border/60 px-4 text-sm font-medium',
                'transition-colors duration-swift hover:border-joy-300 hover:bg-joy-50/50',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                activeId === id && 'border-joy-400 bg-joy-50 text-joy-800',
              )}
            >
              {age.label}
            </Link>
            </EmptyOption>
          );
        })}
      </div>
    </SearchSection>
  );
}
