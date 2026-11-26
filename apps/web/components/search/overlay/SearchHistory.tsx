'use client';

import { X } from 'lucide-react';
import { EmptyOption, SearchSection } from '@/components/search/overlay/SearchSection';
import { clearRecentSearches, removeRecentSearch } from '@/lib/search/search-history';
import { cn } from '@/lib/utils';

interface SearchHistoryProps {
  items: string[];
  activeId: string | null;
  onSelect: (query: string) => void;
  onChange: (items: string[]) => void;
  getItemId: (query: string) => string;
}

export function SearchHistory({ items, activeId, onSelect, onChange, getItemId }: SearchHistoryProps) {
  if (items.length === 0) return null;

  return (
    <SearchSection title="Recent Searches">
      {/* The × and "Clear all" buttons are for pointers; a keyboard uses Delete and Shift+Delete on a highlighted search. */}
      <p className="sr-only">Press Delete to remove a highlighted search, or Shift and Delete to clear them all.</p>
      <ul role="presentation" className="space-y-1">
        {items.map((query) => {
          const id = getItemId(query);
          return (
            <li key={query} role="presentation">
              <EmptyOption id={id} active={activeId === id} className="flex items-center gap-1">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => onSelect(query)}
                  className={cn(
                    'flex min-h-11 flex-1 items-center rounded-button px-3 text-left text-[15px] font-medium',
                    'transition-colors duration-swift hover:bg-surface-mist',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500',
                    activeId === id && 'bg-joy-50 text-joy-800',
                  )}
                >
                  {query}
                </button>
                <button
                  type="button"
                  onClick={() => onChange(removeRecentSearch(query))}
                  aria-label={`Remove ${query} from recent searches`}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-mist hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
                >
                  <X className="h-4 w-4" aria-hidden />
                </button>
              </EmptyOption>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => {
          clearRecentSearches();
          onChange([]);
        }}
        className="inline-flex min-h-11 items-center rounded-button px-3 text-sm font-medium text-muted-foreground transition-colors hover:text-joy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
      >
        Clear all
      </button>
    </SearchSection>
  );
}
