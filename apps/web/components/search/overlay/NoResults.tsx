'use client';

import { Compass } from 'lucide-react';
import { TrendingSearches } from '@/components/search/overlay/TrendingSearches';

interface NoResultsProps {
  query: string;
  trending: string[];
  activeId: string | null;
  onSelectQuery: (query: string) => void;
  getItemId: (key: string, prefix: string) => string;
}

export function NoResults({ query, trending, activeId, onSelectQuery, getItemId }: NoResultsProps) {
  return (
    <div className="space-y-8 py-4 text-center">
      <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-surface-mist">
        <Compass className="h-10 w-10 text-joy-500/40" strokeWidth={1.25} aria-hidden />
      </div>
      <div>
        <h3 className="font-display text-xl font-bold text-surface-ink">No journeys found</h3>
        <p className="mt-2 text-base text-muted-foreground">
          Try another toy, brand or collection for &ldquo;{query}&rdquo;.
        </p>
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
