'use client';

import { Search, Command } from 'lucide-react';
import { useSearchOverlay } from '@/stores/search-overlay-store';
import { SEARCH_INPUT_PLACEHOLDER } from '@/lib/search/search-constants';
import { cn } from '@/lib/utils';

interface HeaderSearchProps {
  className?: string;
}

export function HeaderSearch({ className }: HeaderSearchProps) {
  const open = useSearchOverlay((s) => s.open);

  return (
    <button
      type="button"
      onClick={open}
      className={cn(
        'group relative w-full min-w-0 text-left',
        'transition-[transform,box-shadow] duration-swift ease-delight',
        'hover:scale-[1.01] focus-visible:scale-[1.01] focus-visible:shadow-lift',
        className,
      )}
      aria-label="Open journey finder search"
    >
      <Search
        className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground transition-colors duration-swift group-hover:text-joy-600"
        aria-hidden
      />
      <span
        className={cn(
          'flex h-12 w-full items-center rounded-full border border-border/50 bg-surface-snow/90 pl-12 pr-20',
          'text-sm text-muted-foreground shadow-soft',
          'group-hover:border-border/80 group-hover:shadow-lift',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500/25',
        )}
      >
        {SEARCH_INPUT_PLACEHOLDER}
      </span>
      <kbd className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 items-center gap-0.5 rounded-md border border-border/60 bg-surface-mist px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground xl:flex">
        <Command className="h-3 w-3" aria-hidden />
        K
      </kbd>
    </button>
  );
}
