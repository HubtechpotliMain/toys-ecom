'use client';

import { useEffect } from 'react';
import { ensureSessionStarted, trackFirstParty } from '@/lib/analytics/first-party';

/**
 * Counts the visit once (first-party, no cookie, no personal data): the
 * denominator for "orders per 100 visits". Renders nothing and waits for an
 * idle moment, so it never competes with the page's first paint.
 */
export function VisitBeacon() {
  useEffect(() => {
    const ric = (window as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    if (ric) {
      ric(() => ensureSessionStarted(), { timeout: 4_000 });
      return;
    }
    const timer = window.setTimeout(() => ensureSessionStarted(), 1_500);
    return () => window.clearTimeout(timer);
  }, []);
  return null;
}

/**
 * Ties a search (by the id the API returned for it, never by its words) to
 * this visit. With it, "searched, then clicked / reformulated / left" can be
 * read per visit. Only the first page of a search carries an id.
 */
export function SearchViewBeacon({ searchId, total }: { searchId?: string | null; total: number }) {
  useEffect(() => {
    if (!searchId) return;
    trackFirstParty('search.viewed', { surface: 'search', searchId, total });
  }, [searchId, total]);
  return null;
}
