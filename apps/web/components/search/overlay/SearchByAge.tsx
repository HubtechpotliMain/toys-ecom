'use client';

import Link from 'next/link';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';
import { SearchSection } from '@/components/search/overlay/SearchSection';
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
            <Link
              key={age.href}
              href={age.href}
              id={id}
              onClick={onNavigate}
              replace={replace}
              className={cn(
                'rounded-full border border-border/60 px-3 py-1.5 text-sm font-medium',
                'transition-colors duration-swift hover:border-joy-300 hover:bg-joy-50/50',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                activeId === id && 'border-joy-400 bg-joy-50 text-joy-800',
              )}
            >
              {age.label}
            </Link>
          );
        })}
      </div>
    </SearchSection>
  );
}
