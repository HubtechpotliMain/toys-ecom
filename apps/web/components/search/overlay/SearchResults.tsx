'use client';

import { ResultSection } from '@/components/search/overlay/ResultSection';
import type { SearchResultGroup } from '@/lib/search/search-types';

interface SearchResultsProps {
  groups: SearchResultGroup[];
  activeId: string | null;
  onSelect: () => void;
  isLoading: boolean;
}

export function SearchResults({ groups, activeId, onSelect, isLoading }: SearchResultsProps) {
  if (isLoading) {
    return (
      <div className="space-y-4 px-2 py-4" aria-live="polite" aria-busy="true">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-3 w-24 animate-pulse rounded bg-surface-mist" />
            <div className="h-12 animate-pulse rounded-friendly bg-surface-mist" />
            <div className="h-12 animate-pulse rounded-friendly bg-surface-mist" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6" aria-live="polite">
      {groups.map((group, index) => (
        <ResultSection
          key={group.id}
          group={group}
          activeId={activeId}
          onSelect={onSelect}
          index={index}
        />
      ))}
    </div>
  );
}
