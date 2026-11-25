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
  // On a results page the box shows that search, like a real field would.
  const currentQuery = useSearchOverlay((s) => s.currentQuery);

  return (
    <button
      type="button"
      onClick={() => open()}
      className={cn(
        // h-mp-10 (24px) previously made the site's primary conversion/search
        // entry point barely taller than its own icon — h-11 (44px) matches
        // the rest of the header's tap targets and reads as an actual search
        // field rather than a compact filter chip.
        'group relative flex h-11 w-full min-w-0 items-center rounded-mp-sm border border-mp-border bg-mp-surface-base text-left',
        'transition-[border-color,box-shadow] duration-mp-instant',
        'hover:border-mp-border-strong hover:shadow-soft',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary',
        className,
      )}
      // With no query the visible label is the accessible name. A different
      // aria-label ("Search toys, brands…" under a visible "Search toys,
      // LEGO…") failed WCAG 2.5.3: a voice-control user saying what they see
      // could not activate the button.
      aria-label={currentQuery ? `Search: ${currentQuery}. Edit search` : undefined}
    >
      <Search className="ml-4 h-[18px] w-[18px] shrink-0 text-mp-text-tertiary" aria-hidden />
      {/* The empty-state label uses secondary, not tertiary: it is a real label
          on a button, not an input placeholder, and tertiary (muted at 75%)
          was 3:1 on white. */}
      {currentQuery ? (
        <span className="truncate px-3 text-mp-lg text-mp-text-primary">{currentQuery}</span>
      ) : (
        <span className="truncate px-3 text-mp-lg text-mp-text-secondary">{SEARCH_INPUT_PLACEHOLDER}</span>
      )}
    </button>
  );
}
