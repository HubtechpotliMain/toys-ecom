'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { searchApi } from '@/lib/api';
import type { SearchResult } from '@/lib/api-types';
import { groupSearchResults, flattenSearchGroups } from '@/lib/search/group-results';
import { loadRecentSearches, saveRecentSearch } from '@/lib/search/search-history';
import { loadRecentlyViewed, trackRecentlyViewed } from '@/lib/search/recently-viewed';
import {
  DEFAULT_TRENDING_SEARCHES,
  DEFAULT_POPULAR_BRANDS,
  SEARCH_PASSIONS,
} from '@/lib/search/search-constants';
import { AGE_BANDS } from '@/lib/navigation';
import type { SearchNavItem } from '@/lib/search/search-types';

/**
 * How a search surface leaves itself behind when the shopper navigates away.
 *
 * The mobile overlay pushes a history entry when it opens, so it must REPLACE
 * that entry with the destination — and must not pop it, which would race the
 * navigation and land the shopper back on the page they searched from. The
 * desktop dropdown pushes nothing and keeps the defaults.
 */
export type SearchNavigateAway = {
  /** Close callback for the navigating case; defaults to `onDismiss`. */
  onNavigate?: () => void;
  replaceHistory?: boolean;
};

const DEBOUNCE_MS = 200;

export function getSearchItemId(key: string, prefix: string) {
  return `${prefix}-${key}`;
}

/**
 * Everything the two search surfaces have in common: debounced + race-guarded
 * querying, suggestion/result grouping, the flattened keyboard-navigation list,
 * and recent-search / recently-viewed persistence.
 *
 * It exists because the site now has TWO search UIs — the full-screen overlay
 * (mobile) and the inline header dropdown (desktop, Flipkart style) — and
 * duplicating this logic across them is how the two silently drift apart. The
 * hook owns behaviour only; each surface owns its own markup.
 */
export function useSearchSuggestions({ active }: { active: boolean }) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState(loadRecentlyViewed);
  const [activeIndex, setActiveIndex] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const searchSeqRef = useRef(0);

  const trending = useMemo(() => {
    const fromApi = results?.trending?.filter(Boolean) ?? [];
    return fromApi.length > 0 ? fromApi : [...DEFAULT_TRENDING_SEARCHES];
  }, [results?.trending]);

  const trimmedQuery = query.trim();
  const hasQuery = trimmedQuery.length > 0;

  const resultGroups = useMemo(() => {
    if (!hasQuery || !results) return [];
    return groupSearchResults(results, trimmedQuery);
  }, [hasQuery, results, trimmedQuery]);

  const flatItems: SearchNavItem[] = useMemo(() => {
    if (hasQuery && resultGroups.length > 0) return flattenSearchGroups(resultGroups);
    if (hasQuery) return [];

    const items: SearchNavItem[] = [];
    recentSearches.forEach((q) =>
      items.push({
        id: getSearchItemId(q, 'history'),
        type: 'history',
        label: q,
        href: `/search?q=${encodeURIComponent(q)}`,
      }),
    );
    trending.forEach((t) =>
      items.push({
        id: getSearchItemId(t, 'trending'),
        type: 'trending',
        label: t,
        href: `/search?q=${encodeURIComponent(t)}`,
      }),
    );
    SEARCH_PASSIONS.forEach((p) =>
      items.push({
        id: getSearchItemId(p.href, 'passion'),
        type: 'passion',
        label: p.label,
        href: p.href,
      }),
    );
    AGE_BANDS.forEach((a) =>
      items.push({ id: getSearchItemId(a.href, 'age'), type: 'age', label: a.label, href: a.href }),
    );
    DEFAULT_POPULAR_BRANDS.forEach((b) =>
      items.push({
        id: getSearchItemId(b.href, 'brand'),
        type: 'brand',
        label: b.label,
        href: b.href,
      }),
    );
    recentlyViewed.forEach((p) =>
      items.push({
        id: getSearchItemId(p.id, 'recent'),
        type: 'recent-product',
        label: p.name,
        href: `/products/${p.slug}`,
        product: p,
      }),
    );
    return items;
  }, [hasQuery, resultGroups, recentSearches, trending, recentlyViewed]);

  const activeId = flatItems[activeIndex]?.id ?? null;

  useEffect(() => {
    if (!activeId) return;
    document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const runSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) {
      searchSeqRef.current += 1; // invalidate any in-flight request too
      setResults(null);
      setIsLoading(false);
      return;
    }
    // The debounce only collapses bursts within DEBOUNCE_MS — two calls fired
    // further apart than that can still race on the network. Tag each request
    // with a sequence number and drop the response if a newer request has since
    // been kicked off, so a slow "lego" response can't overwrite the correct
    // results for a since-typed "lego set".
    const seq = ++searchSeqRef.current;
    setIsLoading(true);
    try {
      const res = await searchApi.search(trimmed, { limit: 5 });
      if (seq !== searchSeqRef.current) return;
      setResults(res.data ?? null);
      setActiveIndex(0);
    } catch {
      if (seq !== searchSeqRef.current) return;
      setResults(null);
    } finally {
      if (seq === searchSeqRef.current) setIsLoading(false);
    }
  }, []);

  /**
   * Re-read the localStorage-backed lists. Cheap, and safe to call on every
   * open — a search made in another tab (or on the /search page) should show
   * up in "Recent" the next time the panel is opened.
   */
  const refreshRecents = useCallback(() => {
    setRecentSearches(loadRecentSearches());
    setRecentlyViewed(loadRecentlyViewed());
  }, []);

  /** Full reset — recents plus the query itself. For surfaces that open blank. */
  const reset = useCallback(() => {
    refreshRecents();
    setQuery('');
    setResults(null);
    setActiveIndex(0);
    setIsLoading(false);
  }, [refreshRecents]);

  // localStorage is not readable during SSR, so the lists start empty and are
  // filled in on mount. Surfaces that keep their state across opens (the inline
  // desktop dropdown) rely on this; the overlay additionally resets on open.
  useEffect(() => {
    refreshRecents();
  }, [refreshRecents]);

  useEffect(() => {
    if (!active) return;
    reset();
  }, [active, reset]);

  const handleQueryChange = useCallback(
    (value: string) => {
      setQuery(value);
      setActiveIndex(0);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (!value.trim()) {
        setResults(null);
        setIsLoading(false);
        return;
      }
      setIsLoading(true);
      debounceRef.current = setTimeout(() => runSearch(value), DEBOUNCE_MS);
    },
    [runSearch],
  );

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  const selectQuery = useCallback(
    (q: string) => {
      setQuery(q);
      void runSearch(q);
    },
    [runSearch],
  );

  /**
   * Keyboard traversal shared by both surfaces. `onDismiss` is whatever "close"
   * means for the caller — hiding the inline dropdown, or the overlay's
   * history-aware close.
   */
  const makeKeyDownHandler = useCallback(
    (onDismiss: () => void, nav?: SearchNavigateAway) =>
      (e: React.KeyboardEvent<HTMLInputElement>) => {
        const leave = nav?.onNavigate ?? onDismiss;
        const go = (href: string) =>
          nav?.replaceHistory ? router.replace(href) : router.push(href);
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          setActiveIndex((i) => Math.min(i + 1, Math.max(flatItems.length - 1, 0)));
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          setActiveIndex((i) => Math.max(i - 1, 0));
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          const item = flatItems[activeIndex];
          if (item) {
            const label =
              item.type === 'history' || item.type === 'trending' || item.type === 'suggestion'
                ? item.label
                : trimmedQuery;
            if (label) saveRecentSearch(label);
            if (item.product) trackRecentlyViewed(item.product);
            leave();
            setQuery('');
            go(item.href);
          } else if (trimmedQuery) {
            saveRecentSearch(trimmedQuery);
            leave();
            go(`/search?q=${encodeURIComponent(trimmedQuery)}`);
          }
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          onDismiss();
        }
      },
    [activeIndex, flatItems, router, trimmedQuery],
  );

  /** Called when the user clicks a rendered result rather than pressing Enter. */
  const commitResultNavigation = useCallback(() => {
    if (trimmedQuery) saveRecentSearch(trimmedQuery);
  }, [trimmedQuery]);

  const submitFreeText = useCallback(
    (onDismiss: () => void, nav?: SearchNavigateAway) => {
      if (!trimmedQuery) return;
      saveRecentSearch(trimmedQuery);
      (nav?.onNavigate ?? onDismiss)();
      const href = `/search?q=${encodeURIComponent(trimmedQuery)}`;
      if (nav?.replaceHistory) router.replace(href);
      else router.push(href);
    },
    [router, trimmedQuery],
  );

  return {
    query,
    trimmedQuery,
    hasQuery,
    results,
    resultGroups,
    isLoading,
    trending,
    recentSearches,
    setRecentSearches,
    recentlyViewed,
    activeId,
    flatItems,
    handleQueryChange,
    selectQuery,
    makeKeyDownHandler,
    commitResultNavigation,
    submitFreeText,
    reset,
    refreshRecents,
    /** The query returned nothing and we are no longer loading. */
    showNoResults: hasQuery && !isLoading && resultGroups.length === 0,
    /** There is a query — covers both the loading and the loaded state. */
    showResults: hasQuery && (isLoading || resultGroups.length > 0),
  };
}
