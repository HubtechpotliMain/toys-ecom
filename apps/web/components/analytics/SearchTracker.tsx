'use client';

import { useEffect } from 'react';
import { trackSearch } from '@/lib/analytics/events';

/** GA4 `search` + Meta `Search`, once per distinct search results page. */
export function SearchTracker({ term, resultCount }: { term: string; resultCount: number }) {
  useEffect(() => {
    trackSearch(term, resultCount);
  }, [term, resultCount]);
  return null;
}
