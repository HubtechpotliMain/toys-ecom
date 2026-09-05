import { useInfiniteQuery, useQuery, type InfiniteData } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { SearchView } from '@repo/types';
import { qk } from '@/core/api/query-keys';
import { STALE } from '@/core/api/query-client';
import type { CategoryPage, Paged, ProductListFilters } from '@/core/api/types';
import { catalogApi, CATALOG_PAGE_SIZE } from './api';

function nextPage(meta: { page?: number; limit?: number; total?: number; hasMore?: boolean } | null | undefined) {
  if (!meta) return undefined;
  const page = meta.page ?? 1;
  const limit = meta.limit ?? CATALOG_PAGE_SIZE;
  if (meta.hasMore === false) return undefined;
  if (typeof meta.total === 'number') return page * limit < meta.total ? page + 1 : undefined;
  return meta.hasMore ? page + 1 : undefined;
}

/** De-duplicates by id across pages — the server sorts stably but a product can shift pages while paging. */
export function flattenPages<T extends { id: string }>(data: InfiniteData<{ data: T[] }> | undefined): T[] {
  if (!data) return [];
  const seen = new Set<string>();
  const out: T[] = [];
  for (const page of data.pages) {
    for (const item of page.data) {
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      out.push(item);
    }
  }
  return out;
}

export function useCategoryTree() {
  return useQuery({ queryKey: qk.categories.tree, queryFn: ({ signal }) => catalogApi.categoryTree(signal), staleTime: STALE.medium });
}

/** Category page: first page carries the category + subcategories; later pages only products. */
export function useCategoryProducts(slug: string, filters: ProductListFilters) {
  const query = useInfiniteQuery({
    queryKey: qk.categories.detail(slug, filters),
    queryFn: ({ pageParam, signal }) => catalogApi.category(slug, filters, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last) => nextPage(last.meta),
    staleTime: STALE.minute,
    enabled: Boolean(slug),
  });
  const category = query.data?.pages[0] as CategoryPage | undefined;
  const products = useMemo(() => flattenPages(query.data ? { ...query.data, pages: query.data.pages.map((p) => ({ data: p.products })) } : undefined), [query.data]);
  return { ...query, category, products, total: category?.meta?.total ?? 0 };
}

export function useProducts(filters: ProductListFilters, enabled = true) {
  const query = useInfiniteQuery({
    queryKey: qk.products.list(filters),
    queryFn: ({ pageParam, signal }) => catalogApi.products(filters, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last: Paged<SearchView>) => (last.meta ? nextPage(last.meta) : undefined),
    staleTime: STALE.short,
    enabled,
  });
  const products = useMemo(() => flattenPages(query.data), [query.data]);
  return { ...query, products, total: query.data?.pages[0]?.meta?.total ?? 0 };
}

export function useDiscoveryProducts(type: string, slug: string, filters: ProductListFilters) {
  const landing = useQuery({
    queryKey: qk.discovery.landing(type, slug),
    queryFn: ({ signal }) => catalogApi.discoveryLanding(type, slug, signal),
    staleTime: STALE.medium,
    enabled: Boolean(type && slug),
  });
  const query = useInfiniteQuery({
    queryKey: qk.discovery.products(type, slug, filters),
    queryFn: ({ pageParam, signal }) => catalogApi.discoveryProducts(type, slug, filters, pageParam, signal),
    initialPageParam: 1,
    getNextPageParam: (last: Paged<SearchView>) => (last.meta ? nextPage(last.meta) : undefined),
    staleTime: STALE.minute,
    enabled: Boolean(type && slug),
  });
  const products = useMemo(() => flattenPages(query.data), [query.data]);
  return { landing, ...query, products, total: query.data?.pages[0]?.meta?.total ?? 0 };
}

export function useProduct(slugOrId: string) {
  return useQuery({
    queryKey: qk.product.detail(slugOrId),
    queryFn: ({ signal }) => catalogApi.product(slugOrId, signal),
    staleTime: STALE.medium,
    enabled: Boolean(slugOrId),
  });
}

export function useProductReviews(productId: string | undefined) {
  const query = useInfiniteQuery({
    queryKey: qk.product.reviews(productId ?? ''),
    queryFn: async ({ pageParam, signal }) => {
      const res = await catalogApi.reviews(productId as string, pageParam, signal);
      return res;
    },
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.hasMore ? last.meta.page + 1 : undefined),
    staleTime: STALE.minute,
    enabled: Boolean(productId),
  });
  const reviews = useMemo(() => flattenPages(query.data), [query.data]);
  return { ...query, reviews };
}

export function useBrands() {
  return useQuery({ queryKey: qk.brands.list, queryFn: ({ signal }) => catalogApi.brands(signal), staleTime: STALE.long });
}

export function useBrand(slug: string) {
  return useQuery({ queryKey: qk.brands.detail(slug, {}), queryFn: ({ signal }) => catalogApi.brand(slug, signal), staleTime: STALE.minute, enabled: Boolean(slug) });
}

export function useCollections() {
  return useQuery({ queryKey: qk.collections.list, queryFn: ({ signal }) => catalogApi.collections(signal), staleTime: STALE.long });
}

export function useCollection(slug: string) {
  return useQuery({ queryKey: qk.collections.detail(slug, {}), queryFn: ({ signal }) => catalogApi.collection(slug, signal), staleTime: STALE.minute, enabled: Boolean(slug) });
}

export function useDiscoveryNav() {
  return useQuery({ queryKey: qk.discovery.nav, queryFn: ({ signal }) => catalogApi.discoveryNav(signal), staleTime: STALE.long });
}

export { CATALOG_PAGE_SIZE };
