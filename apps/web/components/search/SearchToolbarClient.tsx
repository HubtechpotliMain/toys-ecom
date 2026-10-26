'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronDown } from 'lucide-react';
import { buildSearchHref, type SearchParamsState } from '@/lib/search/search-url';
import { SEARCH_SORTS, SORT_VALUES } from '@/lib/search/search-filters';
import { useSearchOverlay } from '@/stores/search-overlay-store';

/** Desktop sort: one compact select instead of a row of six chips. */
export function SearchSortSelect({ state }: { state: SearchParamsState }) {
  const router = useRouter();
  const current = state.sort && SORT_VALUES.has(state.sort) ? state.sort : 'relevance';
  return (
    <label className="relative flex items-center gap-2 text-mp-md text-mp-text-secondary">
      <span className="whitespace-nowrap">Sort by</span>
      <span className="relative">
        <select
          value={current}
          onChange={(e) => router.push(buildSearchHref(state, { sort: e.target.value }))}
          className="h-10 cursor-pointer appearance-none rounded-mp-sm border border-mp-border bg-mp-surface-base py-0 pl-3 pr-9 text-mp-md font-semibold text-mp-text-primary hover:border-mp-border-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-mp-brand-primary"
        >
          {SEARCH_SORTS.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
        <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-mp-text-tertiary" aria-hidden />
      </span>
    </label>
  );
}

/**
 * The results heading takes focus whenever the search changes, so keyboard
 * and screen-reader users land on the new results (and the "Skip to main
 * content" link, the first focusable element, is no longer what receives
 * focus after navigating from the search box).
 */
export function SearchResultsHeading({
  children,
  focusKey,
  query,
}: {
  children: React.ReactNode;
  focusKey: string;
  /** Published to the header search box while this page is on screen. */
  query: string;
}) {
  const ref = useRef<HTMLHeadingElement>(null);
  const setCurrentQuery = useSearchOverlay((s) => s.setCurrentQuery);
  useEffect(() => {
    setCurrentQuery(query);
    return () => setCurrentQuery('');
  }, [query, setCurrentQuery]);
  useEffect(() => {
    const active = document.activeElement;
    // Do not steal focus from a control the shopper is using on this page.
    if (active && active !== document.body && active.closest('main, [role="dialog"]') && !active.matches('a[href="#main-content"]')) {
      return;
    }
    ref.current?.focus({ preventScroll: true });
  }, [focusKey]);
  return (
    <h1
      ref={ref}
      tabIndex={-1}
      className="font-display text-xl font-bold leading-tight text-mp-text-primary outline-none sm:text-2xl"
    >
      {children}
    </h1>
  );
}
