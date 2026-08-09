'use client';

import { Search } from 'lucide-react';
import { useSearchOverlay } from '@/stores/search-overlay-store';
import { cn } from '@/lib/utils';

interface HeaderSearchProps {
  className?: string;
}

/**
 * Marketplace search trigger — large, prominent, dominant in header.
 * Opens the full search overlay on click or Cmd/Ctrl+K.
 */
export function HeaderSearch({ className }: HeaderSearchProps) {
  const open = useSearchOverlay((s) => s.open);

  return (
    <button
      type="button"
      onClick={open}
      className={cn(
        'group relative w-full min-w-0 text-left',
        'transition-[box-shadow,border-color] duration-mp-instant ease-out',
        'hover:shadow-mp-card-hover',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-1',
        className,
      )}
      aria-label="Search toys, brands, characters and more"
    >
      <Search
        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-surface-ink-muted transition-colors duration-mp-instant group-hover:text-surface-ink"
        aria-hidden
      />
      <span
        className={cn(
          'flex h-9 w-full items-center rounded-mp-sm border border-border bg-surface-snow pl-9 pr-4',
          'text-mp-md text-surface-ink-muted',
          'group-hover:border-spark-500/50',
        )}
      >
        Search toys, brands, characters &amp; more
      </span>
      <kbd className="pointer-events-none absolute right-2 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-mp-xs border border-border/60 bg-surface-mist px-1.5 py-0.5 text-[10px] font-medium text-surface-ink-muted xl:flex">
        ⌘K
      </kbd>
    </button>
  );
}
