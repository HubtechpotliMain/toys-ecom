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
    if (!searchId || alreadyReported(searchId)) return;
    trackFirstParty('search.viewed', { surface: 'search', searchId, total });
  }, [searchId, total]);
  return null;
}

const SEEN_KEY = 'kj_search_seen_v1';
const seenThisPage = new Set<string>();

/**
 * Coming Back to a results page shows the same search again (the browser
 * reuses the page it already has); that is not a second view. Remembered per
 * tab, newest 30.
 */
function alreadyReported(searchId: string): boolean {
  if (seenThisPage.has(searchId)) return true;
  seenThisPage.add(searchId);
  try {
    const seen: string[] = JSON.parse(window.sessionStorage.getItem(SEEN_KEY) ?? '[]');
    if (Array.isArray(seen) && seen.includes(searchId)) return true;
    window.sessionStorage.setItem(SEEN_KEY, JSON.stringify([...(Array.isArray(seen) ? seen : []), searchId].slice(-30)));
  } catch {
    /* no storage: the in-memory set still covers this page */
  }
  return false;
}
