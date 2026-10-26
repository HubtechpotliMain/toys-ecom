'use client';

import { ResultSection } from '@/components/search/overlay/ResultSection';
import type { SearchNavItem, SearchResultGroup } from '@/lib/search/search-types';

interface SearchResultsProps {
  groups: SearchResultGroup[];
  activeId: string | null;
  onSelect: (item?: SearchNavItem) => void;
  isLoading: boolean;
  /** "Showing suggestions for …" when the typed word was corrected. */
  correctedQuery?: string | null;
}

export function SearchResults({ groups, activeId, onSelect, isLoading, correctedQuery }: SearchResultsProps) {
  // Keep the previous suggestions on screen while the next ones load (no
  // flash to a skeleton on every keystroke); only show a skeleton when there
  // is nothing yet.
  if (isLoading && groups.length === 0) {
    return (
      <div className="space-y-4 px-2 py-4" aria-busy="true">
        {[1, 2, 3].map((i) => (
          <div key={i} className="space-y-2">
            <div className="h-3 w-24 animate-pulse rounded bg-surface-mist motion-reduce:animate-none" />
            <div className="h-12 animate-pulse rounded-friendly bg-surface-mist motion-reduce:animate-none" />
            <div className="h-12 animate-pulse rounded-friendly bg-surface-mist motion-reduce:animate-none" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-6" aria-busy={isLoading}>
      {correctedQuery ? (
        <p className="px-1 text-sm text-muted-foreground">
          Showing suggestions for <span className="font-semibold text-surface-ink">{correctedQuery}</span>
        </p>
      ) : null}
      {groups.map((group, index) => (
        <ResultSection key={group.id} group={group} activeId={activeId} onSelect={onSelect} index={index} />
      ))}
    </div>
  );
}
