'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { searchApi } from '@/lib/api';
import type { AutocompleteResult } from '@/lib/api-types';
import { groupSearchResults, flattenSearchGroups, searchHref } from '@/lib/search/group-results';
import { clearRecentSearches, loadRecentSearches, removeRecentSearch, saveRecentSearch } from '@/lib/search/search-history';
import { loadRecentlyViewed, trackRecentlyViewed } from '@/lib/search/recently-viewed';
import { rememberSearchClick } from '@/lib/search/search-attribution';
import {
  DEFAULT_TRENDING_SEARCHES,
  DEFAULT_POPULAR_BRANDS,
  SEARCH_PASSIONS,
} from '@/lib/search/search-constants';
import { AGE_BANDS } from '@/lib/navigation';
import { canPrefetch } from '@/lib/network';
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

/**
 * 180ms: below the ~200ms where a pause reads as "it stopped", above the
 * gap between keystrokes of most typists, so a word costs one request.
 */
const DEBOUNCE_MS = 180;
/** One character matches half the catalogue; start suggesting at two. */
const MIN_CHARS = 2;
/** Recent identical prefixes are answered from memory — backspacing is free. */
const MEMO_SIZE = 30;

export function getSearchItemId(key: string, prefix: string) {
  return `${prefix}-${key}`;
}

/**
 * Everything the two search surfaces have in common: debounced, cancellable,
 * race-guarded suggestions; grouping; the flattened keyboard-navigation list;
 * and recent-search / recently-viewed persistence.
 *
 * Two surfaces — the full-screen overlay (mobile) and the inline header
 * dropdown (desktop) — share this so their behaviour cannot drift. The hook
 * owns behaviour only; each surface owns its own markup.
 */
export function useSearchSuggestions({
  active,
  productLimit = 5,
  compact = false,
}: {
  active: boolean;
  productLimit?: number;
  /** The phone screen: at most eight suggestion rows (see `groupSearchResults`). */
  compact?: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<AutocompleteResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState(loadRecentlyViewed);
  const [apiTrending, setApiTrending] = useState<string[]>([]);
  /** -1 = nothing highlighted: Enter searches exactly what was typed. */
  const [activeIndex, setActiveIndex] = useState(-1);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const abortRef = useRef<AbortController | null>(null);
  const searchSeqRef = useRef(0);
  const memoRef = useRef(new Map<string, AutocompleteResult>());
  const trendingLoadedRef = useRef(false);

  const trending = useMemo(
    () => (apiTrending.length > 0 ? apiTrending : [...DEFAULT_TRENDING_SEARCHES]),
    [apiTrending],
  );

  const trimmedQuery = query.trim();
  // One character is not a query yet: keep showing recents and trending.
  const hasQuery = trimmedQuery.length >= MIN_CHARS;

  const resultGroups = useMemo(() => {
    if (!hasQuery || !results) return [];
    return groupSearchResults(results, trimmedQuery, { productLimit, compact });
  }, [hasQuery, results, trimmedQuery, productLimit, compact]);

  const flatItems: SearchNavItem[] = useMemo(() => {
    if (hasQuery && resultGroups.length > 0) return flattenSearchGroups(resultGroups);
    if (hasQuery) return [];

    const items: SearchNavItem[] = [];
    recentSearches.forEach((q) =>
      items.push({ id: getSearchItemId(q, 'history'), type: 'history', label: q, href: searchHref(q), suggestionType: 'recent' }),
    );
    trending.forEach((t) =>
      items.push({ id: getSearchItemId(t, 'trending'), type: 'trending', label: t, href: searchHref(t), suggestionType: 'trending' }),
    );
    SEARCH_PASSIONS.forEach((p) =>
      items.push({ id: getSearchItemId(p.href, 'passion'), type: 'passion', label: p.label, href: p.href }),
    );
    AGE_BANDS.forEach((a) =>
      items.push({ id: getSearchItemId(a.href, 'age'), type: 'age', label: a.label, href: a.href }),
    );
    DEFAULT_POPULAR_BRANDS.forEach((b) =>
      items.push({ id: getSearchItemId(b.href, 'brand'), type: 'brand', label: b.label, href: b.href }),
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

  const activeId = activeIndex >= 0 ? (flatItems[activeIndex]?.id ?? null) : null;

  useEffect(() => {
    if (!activeId) return;
    document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  // The product the shopper has arrowed to is very likely the next page:
  // fetch it now, so Enter feels instant. One page at a time, and never on
  // Save-Data or a 2G-class connection.
  const activeProductHref = activeIndex >= 0 && flatItems[activeIndex]?.type === 'product' ? flatItems[activeIndex]!.href : null;
  useEffect(() => {
    if (activeProductHref && canPrefetch()) router.prefetch(activeProductHref);
  }, [activeProductHref, router]);

  const runSearch = useCallback(async (q: string) => {
    const trimmed = q.trim();
    abortRef.current?.abort();
    if (trimmed.length < MIN_CHARS) {
      searchSeqRef.current += 1; // invalidate any in-flight request too
      setResults(null);
      setIsLoading(false);
      return;
    }
    const key = trimmed.toLowerCase();
    const memo = memoRef.current.get(key);
    if (memo) {
      searchSeqRef.current += 1;
      setResults(memo);
      setFailed(false);
      setIsLoading(false);
      return;
    }
    // Abort the superseded request (saves the API work), and tag each request
    // so a late response that slips past the abort still cannot overwrite the
    // answer to a newer query.
    const controller = new AbortController();
    abortRef.current = controller;
    const seq = ++searchSeqRef.current;
    setIsLoading(true);
    try {
      const res = await searchApi.autocomplete(trimmed, controller.signal);
      if (seq !== searchSeqRef.current) return;
      const data = res.data ?? null;
      if (data) {
        memoRef.current.set(key, data);
        if (memoRef.current.size > MEMO_SIZE) {
          memoRef.current.delete(memoRef.current.keys().next().value as string);
        }
      }
      setResults(data);
      setFailed(false);
      setActiveIndex(-1);
    } catch {
      if (seq !== searchSeqRef.current || controller.signal.aborted) return;
      setResults(null);
      setFailed(true);
    } finally {
      if (seq === searchSeqRef.current) setIsLoading(false);
    }
  }, []);

  /**
   * Re-read the localStorage-backed lists, and fetch trending searches once.
   * Cheap and safe to call on every open — a search made in another tab (or
   * on the /search page) should show up in "Recent" next time.
   */
  const refreshRecents = useCallback(() => {
    setRecentSearches(loadRecentSearches());
    setRecentlyViewed(loadRecentlyViewed());
    if (!trendingLoadedRef.current) {
      trendingLoadedRef.current = true;
      void searchApi
        .trending(8)
        .then((res) => {
          const popular = res.data?.['trending'] ?? [];
          if (popular.length) setApiTrending(popular);
        })
        .catch(() => undefined);
    }
  }, []);

  /** Full reset — recents plus the query itself. For surfaces that open blank. */
  const reset = useCallback(() => {
    refreshRecents();
    abortRef.current?.abort();
    setQuery('');
    setResults(null);
    setActiveIndex(-1);
    setIsLoading(false);
    setFailed(false);
  }, [refreshRecents]);

  // localStorage is not readable during SSR, so the lists start empty and are
  // filled in on mount.
  useEffect(() => {
    setRecentSearches(loadRecentSearches());
    setRecentlyViewed(loadRecentlyViewed());
  }, []);

  useEffect(() => {
    if (!active) return;
    reset();
  }, [active, reset]);

  const handleQueryChange = useCallback(
    (value: string) => {
      setQuery(value);
      setActiveIndex(-1);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (value.trim().length < MIN_CHARS) {
        abortRef.current?.abort();
        searchSeqRef.current += 1;
        setResults(null);
        setIsLoading(false);
        setFailed(false);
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
      abortRef.current?.abort();
    },
    [],
  );

  const selectQuery = useCallback(
    (q: string) => {
      setQuery(q);
      setActiveIndex(-1);
      void runSearch(q);
    },
    [runSearch],
  );

  /** Analytics + local history for a chosen suggestion. Never blocks navigation. */
  const reportSelection = useCallback(
    (item: SearchNavItem) => {
      const position = flatItems.findIndex((i) => i.id === item.id) + 1;
      const searchedFor = item.suggestionType === 'query' || item.suggestionType === 'correction' ? item.label : trimmedQuery;
      if (searchedFor) saveRecentSearch(searchedFor);
      if (item.product) {
        trackRecentlyViewed(item.product);
        rememberSearchClick(item.product, searchedFor);
      }
      if (searchedFor && item.suggestionType) {
        void searchApi.event({
          type: item.suggestionType === 'correction' ? 'correction_accepted' : 'suggestion_selected',
          query: trimmedQuery || searchedFor,
          suggestionType: item.suggestionType,
          productId: item.product?.id,
          position: position > 0 ? position : undefined,
          surface: 'autocomplete',
        });
      }
    },
    [flatItems, trimmedQuery],
  );

  /**
   * Keyboard traversal shared by both surfaces. `onDismiss` is whatever "close"
   * means for the caller — hiding the inline dropdown, or the overlay's
   * history-aware close.
   */
  const makeKeyDownHandler = useCallback(
    (onDismiss: () => void, nav?: SearchNavigateAway) =>
      (e: React.KeyboardEvent<HTMLInputElement>) => {
        // Enter/arrows while an IME (Hindi, Tamil, …) is composing belong to
        // the IME — they pick a candidate, they do not submit the search.
        if (e.nativeEvent.isComposing || e.keyCode === 229) return;
        const leave = nav?.onNavigate ?? onDismiss;
        const go = (href: string) => (nav?.replaceHistory ? router.replace(href) : router.push(href));
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          if (!flatItems.length) return;
          setActiveIndex((i) => (i + 1 >= flatItems.length ? 0 : i + 1));
          return;
        }
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          if (!flatItems.length) return;
          setActiveIndex((i) => (i <= 0 ? flatItems.length - 1 : i - 1));
          return;
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          const item = activeIndex >= 0 ? flatItems[activeIndex] : undefined;
          if (item) {
            reportSelection(item);
            leave();
            setQuery('');
            go(item.href);
          } else if (trimmedQuery) {
            // Nothing highlighted: search for exactly what was typed.
            saveRecentSearch(trimmedQuery);
            leave();
            go(searchHref(trimmedQuery));
          }
          return;
        }
        // Delete on a highlighted recent search forgets it; Shift+Delete
        // forgets them all. (The × and "Clear all" buttons are for pointers:
        // Tab leaves the panel, so a keyboard cannot reach them.)
        if (e.key === 'Delete' && activeIndex >= 0 && flatItems[activeIndex]?.type === 'history') {
          e.preventDefault();
          if (e.shiftKey) {
            clearRecentSearches();
            setRecentSearches([]);
            setActiveIndex(-1);
            return;
          }
          setRecentSearches(removeRecentSearch(flatItems[activeIndex]!.label));
          setActiveIndex((i) => Math.min(i, flatItems.length - 2));
          return;
        }
        if (e.key === 'Escape') {
          e.preventDefault();
          if (activeIndex >= 0) setActiveIndex(-1);
          else onDismiss();
          return;
        }
        if (e.key === 'Tab') {
          // Let focus move on; just stop showing suggestions.
          onDismiss();
        }
      },
    [activeIndex, flatItems, reportSelection, router, trimmedQuery],
  );

  /** Called when the user clicks a rendered result rather than pressing Enter. */
  const commitResultNavigation = useCallback(
    (item?: SearchNavItem) => {
      if (item) reportSelection(item);
      else if (trimmedQuery) saveRecentSearch(trimmedQuery);
    },
    [reportSelection, trimmedQuery],
  );

  /** Search for a given text (a spoken search): the same path as typing it and pressing Enter. */
  const submitText = useCallback(
    (text: string, onDismiss: () => void, nav?: SearchNavigateAway) => {
      const q = text.trim();
      if (!q) return;
      saveRecentSearch(q);
      (nav?.onNavigate ?? onDismiss)();
      const href = searchHref(q);
      if (nav?.replaceHistory) router.replace(href);
      else router.push(href);
    },
    [router],
  );

  const submitFreeText = useCallback(
    (onDismiss: () => void, nav?: SearchNavigateAway) => submitText(trimmedQuery, onDismiss, nav),
    [submitText, trimmedQuery],
  );



  return {
    query,
    trimmedQuery,
    hasQuery,
    results,
    resultGroups,
    isLoading,
    failed,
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
    submitText,
    reset,
    refreshRecents,
    /** Announced to screen readers. */
    statusMessage: isLoading
      ? 'Loading suggestions'
      : hasQuery
        ? `${flatItems.length} suggestion${flatItems.length === 1 ? '' : 's'} available`
        : '',
    /** The query returned nothing (or failed) and we are no longer loading. */
    showNoResults: hasQuery && !isLoading && resultGroups.length === 0,
    /** There is a query — covers both the loading and the loaded state. */
    showResults: hasQuery && (isLoading || resultGroups.length > 0),
  };
}
