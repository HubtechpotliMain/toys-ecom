'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Dialog, DialogContent, DialogTitle } from '@repo/ui/dialog';
import { SearchInput } from '@/components/search/overlay/SearchInput';
import { EmptyState } from '@/components/search/overlay/EmptyState';
import { NoResults } from '@/components/search/overlay/NoResults';
import { SearchResults } from '@/components/search/overlay/SearchResults';
import { searchApi } from '@/lib/api';
import type { SearchResult } from '@/lib/api-types';
import { groupSearchResults, flattenSearchGroups } from '@/lib/search/group-results';
import { loadRecentSearches, saveRecentSearch } from '@/lib/search/search-history';
import { loadRecentlyViewed, trackRecentlyViewed } from '@/lib/search/recently-viewed';
import { DEFAULT_TRENDING_SEARCHES, DEFAULT_POPULAR_BRANDS, SEARCH_PASSIONS } from '@/lib/search/search-constants';
import { AGE_BANDS } from '@/lib/navigation';
import type { SearchNavItem } from '@/lib/search/search-types';
import { useSearchOverlay } from '@/stores/search-overlay-store';
import { cn } from '@/lib/utils';

const DEBOUNCE_MS = 200;

function getItemId(key: string, prefix: string) {
  return `${prefix}-${key}`;
}

export function SearchOverlay() {
  const router = useRouter();
  const { isOpen, close, open } = useSearchOverlay();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [recentSearches, setRecentSearches] = useState<string[]>([]);
  const [recentlyViewed, setRecentlyViewed] = useState(loadRecentlyViewed);
  const [activeIndex, setActiveIndex] = useState(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const searchSeqRef = useRef(0);
  // Tracks whether *this* overlay session pushed the history entry below, so
  // closeOverlay() knows whether to consume it (history.back()) or there's
  // nothing to consume (e.g. already popped by the user's own Back tap).
  const pushedStateRef = useRef(false);

  // The overlay is plain client state (`isOpen`), invisible to the browser's
  // history stack. Without this, tapping the mobile/hardware Back button
  // doesn't close the overlay at all — it navigates the page underneath,
  // leaving the full-screen overlay stuck on top of a now-mismatched page
  // (reads as "the whole site is blocked"). Pushing a history entry on open
  // makes Back close the overlay first, like every native app sheet/modal.
  useEffect(() => {
    if (!isOpen) return;
    window.history.pushState({ searchOverlay: true }, '');
    pushedStateRef.current = true;
    const onPopState = () => {
      pushedStateRef.current = false;
      close();
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  // Use this (not the raw store `close`) for every user-initiated close —
  // X/backdrop/Escape/selecting a result — so the pushed history entry from
  // above is consumed via history.back() instead of left dangling (which
  // would otherwise make the *next* Back press on the underlying page a
  // silent no-op).
  const closeOverlay = useCallback(() => {
    if (pushedStateRef.current) {
      pushedStateRef.current = false;
      window.history.back();
    } else {
      close();
    }
  }, [close]);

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
    if (hasQuery && resultGroups.length > 0) {
      return flattenSearchGroups(resultGroups);
    }
    if (hasQuery) return [];

    const items: SearchNavItem[] = [];
    recentSearches.forEach((q) =>
      items.push({ id: getItemId(q, 'history'), type: 'history', label: q, href: `/search?q=${encodeURIComponent(q)}` }),
    );
    trending.forEach((t) =>
      items.push({ id: getItemId(t, 'trending'), type: 'trending', label: t, href: `/search?q=${encodeURIComponent(t)}` }),
    );
    SEARCH_PASSIONS.forEach((p) =>
      items.push({ id: getItemId(p.href, 'passion'), type: 'passion', label: p.label, href: p.href }),
    );
    AGE_BANDS.forEach((a) =>
      items.push({ id: getItemId(a.href, 'age'), type: 'age', label: a.label, href: a.href }),
    );
    DEFAULT_POPULAR_BRANDS.forEach((b) =>
      items.push({ id: getItemId(b.href, 'brand'), type: 'brand', label: b.label, href: b.href }),
    );
    recentlyViewed.forEach((p) =>
      items.push({
        id: getItemId(p.id, 'recent'),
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
    // The debounce only collapses bursts within DEBOUNCE_MS — two calls
    // fired further apart than that can still race on the network. Tag each
    // request with a sequence number and drop the response if a newer
    // request has since been kicked off, so a slow "lego" response can't
    // overwrite the correct results for a since-typed "lego set".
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

  useEffect(() => {
    if (!isOpen) return;
    setRecentSearches(loadRecentSearches());
    setRecentlyViewed(loadRecentlyViewed());
    setQuery('');
    setResults(null);
    setActiveIndex(0);
  }, [isOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const handleQueryChange = (value: string) => {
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
  };

  const navigate = useCallback(
    (href: string, label?: string, product?: SearchNavItem['product']) => {
      if (label) saveRecentSearch(label);
      if (product) trackRecentlyViewed(product);
      closeOverlay();
      setQuery('');
      router.push(href);
    },
    [closeOverlay, router],
  );

  const handleResultNavigate = useCallback(() => {
    if (trimmedQuery) saveRecentSearch(trimmedQuery);
    closeOverlay();
  }, [trimmedQuery, closeOverlay]);

  const handleSelectQuery = (q: string) => {
    setQuery(q);
    runSearch(q);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((i) => Math.min(i + 1, Math.max(flatItems.length - 1, 0)));
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((i) => Math.max(i - 1, 0));
    }
    if (e.key === 'Enter') {
      e.preventDefault();
      const item = flatItems[activeIndex];
      if (item) {
        navigate(item.href, item.type === 'history' || item.type === 'trending' || item.type === 'suggestion' ? item.label : trimmedQuery, item.product);
      } else if (trimmedQuery) {
        saveRecentSearch(trimmedQuery);
        closeOverlay();
        router.push(`/search?q=${encodeURIComponent(trimmedQuery)}`);
      }
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      closeOverlay();
    }
  };

  const showNoResults = hasQuery && !isLoading && resultGroups.length === 0;
  const showResults = hasQuery && (isLoading || resultGroups.length > 0);

  return (
    <Dialog open={isOpen} onOpenChange={(next) => !next && closeOverlay()}>
      <DialogContent
        aria-modal="true"
        onOpenAutoFocus={(e) => e.preventDefault()}
        className={cn(
          'flex max-h-[min(85vh,720px)] flex-col gap-0 overflow-hidden border-mp-border bg-mp-surface-base p-0 shadow-md',
          'max-lg:fixed max-lg:inset-0 max-lg:h-[100dvh] max-lg:max-h-[100dvh] max-lg:w-full max-lg:max-w-none max-lg:translate-x-0 max-lg:translate-y-0 max-lg:rounded-none max-lg:border-0',
          'lg:top-[10vh] lg:max-w-[900px] lg:translate-y-0',
          'data-[state=open]:animate-in data-[state=closed]:animate-out',
          'data-[state=open]:fade-in-0 data-[state=closed]:fade-out-0',
          'data-[state=open]:slide-in-from-top-3 data-[state=closed]:slide-out-to-top-1',
          'data-[state=open]:duration-[250ms] data-[state=closed]:duration-150',
          '!zoom-in-0 !zoom-out-0',
          '[&>button.absolute]:hidden',
        )}
      >
        <DialogTitle className="sr-only">Search Khilona Junction</DialogTitle>

        <SearchInput
          value={query}
          onChange={handleQueryChange}
          onKeyDown={handleKeyDown}
          onClear={() => handleQueryChange('')}
        />

        <div
          className="flex-1 overflow-y-auto overscroll-contain px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-2 sm:px-6 sm:pb-6"
          role="listbox"
          aria-label="Search suggestions and results"
        >
          {!hasQuery ? (
            <EmptyState
              trending={trending}
              recentSearches={recentSearches}
              recentlyViewed={recentlyViewed}
              activeId={activeId}
              onSelectQuery={handleSelectQuery}
              onRecentChange={setRecentSearches}
              onNavigate={closeOverlay}
              getItemId={getItemId}
            />
          ) : null}

          {showResults ? (
            <SearchResults
              groups={resultGroups}
              activeId={activeId}
              onSelect={handleResultNavigate}
              isLoading={isLoading}
            />
          ) : null}

          {showNoResults ? (
            <NoResults
              query={trimmedQuery}
              trending={trending}
              activeId={activeId}
              onSelectQuery={handleSelectQuery}
              getItemId={getItemId}
            />
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
