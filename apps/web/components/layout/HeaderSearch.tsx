'use client';

import { Search } from 'lucide-react';
import { useSearchOverlay } from '@/stores/search-overlay-store';
import { SEARCH_INPUT_PLACEHOLDER } from '@/lib/search/search-constants';
import { cn } from '@/lib/utils';

interface HeaderSearchProps {
  className?: string;
}

/**
 * Prominent header search trigger — opens the full suggestion overlay
 * (products/categories/brands/recent/popular, arrow-key navigation) on
 * click, Enter, or Space. Styled as a real search field, not an icon button,
 * per marketplace search-is-primary-discovery requirement.
 */
export function HeaderSearch({ className }: HeaderSearchProps) {
  const open = useSearchOverlay((s) => s.open);

  return (
    <button
      type="button"
      onClick={open}
      className={cn(
        'group relative flex h-mp-10 w-full min-w-0 items-center rounded-mp-sm border border-mp-border bg-mp-surface-base text-left',
        'transition-[border-color,box-shadow] duration-mp-instant',
        'hover:border-mp-border-strong',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
        className,
      )}
      aria-label="Search toys, brands, characters & more"
    >
      <Search className="ml-mp-9 h-4 w-4 shrink-0 text-mp-text-tertiary" aria-hidden />
      <span className="truncate px-mp-6 text-mp-md text-mp-text-tertiary">{SEARCH_INPUT_PLACEHOLDER}</span>
    </button>
  );
}
