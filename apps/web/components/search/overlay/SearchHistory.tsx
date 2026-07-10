'use client';

import { X } from 'lucide-react';
import { SearchSection } from '@/components/search/overlay/SearchSection';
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
      <ul className="space-y-1">
        {items.map((query) => {
          const id = getItemId(query);
          return (
            <li key={query}>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  id={id}
                  onClick={() => onSelect(query)}
                  className={cn(
                    'flex min-h-10 flex-1 items-center rounded-button px-3 text-left text-[15px] font-medium',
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
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-surface-mist hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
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
        className="text-sm font-medium text-muted-foreground transition-colors hover:text-joy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 rounded-button px-1"
      >
        Clear all
      </button>
    </SearchSection>
  );
}
