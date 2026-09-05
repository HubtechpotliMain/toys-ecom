import { useEffect, useMemo, useState } from 'react';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { create } from 'zustand';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import { kv } from '@/core/storage/mmkv';
import { analytics } from '@/core/analytics/analytics';
import type { ProductListFilters } from '@/core/api/types';
import { catalogApi, CATALOG_PAGE_SIZE } from '@/features/catalog/api';
import { flattenPages } from '@/features/catalog/hooks';

const RECENT_KEY = 'kj.search.recent';
const MAX_RECENT = 8;

interface RecentStore {
  recent: string[];
  add: (q: string) => void;
  remove: (q: string) => void;
  clear: () => void;
}

export const useRecentSearches = create<RecentStore>((set) => ({
  recent: kv.getJson<string[]>(RECENT_KEY) ?? [],
  add: (q) =>
    set((s) => {
      const term = q.trim();
      if (term.length < 2) return s;
      const recent = [term, ...s.recent.filter((r) => r.toLowerCase() !== term.toLowerCase())].slice(0, MAX_RECENT);
      kv.setJson(RECENT_KEY, recent);
      return { recent };
    }),
  remove: (q) =>
    set((s) => {
      const recent = s.recent.filter((r) => r !== q);
      kv.setJson(RECENT_KEY, recent);
      return { recent };
    }),
  clear: () => {
    kv.remove(RECENT_KEY);
    set({ recent: [] });
  },
}));

export function useDebounced<T>(value: T, delay = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return debounced;
}

/** Suggestions are debounced and cancelled per keystroke via the query signal. */
export function useSuggestions(input: string) {
  const q = useDebounced(input.trim(), 250);
  return useQuery({
    queryKey: qk.search.suggestions(q),
    queryFn: ({ signal }) => catalogApi.suggestions(q, signal),
    enabled: q.length >= 2,
    staleTime: STALE.short,
    placeholderData: (prev) => prev,
  });
}

export function useTrendingSearches() {
  return useQuery({
    queryKey: qk.search.trending,
    queryFn: async ({ signal }) => {
      const res = await catalogApi.trending(signal);
      if (Array.isArray(res)) return res.map((r) => r.query).filter(Boolean);
      return res.trending ?? [];
    },
    staleTime: STALE.medium,
  });
}

/**
 * Results: infinite by offset; the key includes filters so a filter change
 * starts a fresh query and the previous request is aborted by React Query.
 */
export function useSearchResults(q: string, filters: ProductListFilters & { categoryId?: string; brandId?: string; minRating?: number }) {
  const term = q.trim();
  const query = useInfiniteQuery({
    queryKey: qk.search.results(term, filters),
    queryFn: async ({ pageParam, signal }) => {
      const res = await catalogApi.search(term, filters, pageParam, signal);
      return { ...res, data: res.products, offset: pageParam };
    },
    initialPageParam: 0,
    getNextPageParam: (last) => {
      const next = last.offset + CATALOG_PAGE_SIZE;
      return next < (last.total ?? 0) && last.products.length === CATALOG_PAGE_SIZE ? next : undefined;
    },
    enabled: term.length >= 1,
    staleTime: STALE.short,
  });
  const products = useMemo(() => flattenPages(query.data), [query.data]);
  const first = query.data?.pages[0];

  useEffect(() => {
    if (first && term) analytics.track('search', { query: term, resultCount: first.total ?? products.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [first?.query]);

  return { ...query, products, total: first?.total ?? 0, entities: first };
}
