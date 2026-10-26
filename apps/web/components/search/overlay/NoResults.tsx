'use client';

import Link from 'next/link';
import { Compass, Search } from 'lucide-react';
import { TrendingSearches } from '@/components/search/overlay/TrendingSearches';
import { searchHref } from '@/lib/search/group-results';
import { useSearchLinkReplace } from '@/lib/search/search-navigation';

interface NoResultsProps {
  query: string;
  trending: string[];
  activeId: string | null;
  onSelectQuery: (query: string) => void;
  getItemId: (key: string, prefix: string) => string;
  /** Suggestions could not be loaded (network/API), as opposed to "nothing matches". */
  failed?: boolean;
  onNavigate?: () => void;
}

export function NoResults({ query, trending, activeId, onSelectQuery, getItemId, failed, onNavigate }: NoResultsProps) {
  const replace = useSearchLinkReplace();
  return (
    <div className="space-y-8 py-4 text-center">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-surface-mist">
        <Compass className="h-10 w-10 text-joy-500/40" strokeWidth={1.25} aria-hidden />
      </div>
      <div>
        <h3 className="font-display text-xl font-bold text-surface-ink">
          {failed ? 'Suggestions are taking a break' : 'No quick matches'}
        </h3>
        <p className="mt-2 text-base text-muted-foreground">
          {failed
            ? 'You can still search — press Enter or tap below.'
            : <>Nothing matched &ldquo;{query}&rdquo; as you typed. A full search also checks spellings and similar words.</>}
        </p>
        <Link
          href={searchHref(query)}
          replace={replace}
          onClick={onNavigate}
          className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-button bg-joy-700 px-4 text-sm font-semibold text-white hover:bg-joy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2"
        >
          <Search className="h-4 w-4" aria-hidden />
          Search for &ldquo;{query}&rdquo;
        </Link>
      </div>
      <TrendingSearches
        items={trending}
        activeId={activeId}
        onSelect={onSelectQuery}
        getItemId={(q) => getItemId(q, 'trending')}
      />
    </div>
  );
}
