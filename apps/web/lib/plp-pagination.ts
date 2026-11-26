import type { SearchView } from '@repo/types';
import { catalogApi, discoveryApi, searchApi } from '@/lib/api';
import { fetchHomeFeedPage } from '@/lib/home-feed';

/** Where a progressively-loaded product listing gets its next batches from. */
export type ListingSource =
  | { kind: 'category'; slug: string }
  | { kind: 'products' }
  /** An age, interest, occasion or budget page (`/explore/:type/:slug`). */
  | { kind: 'discovery'; type: string; slug: string }
  /**
   * Search results for `q`. Only the first page of a search is logged as a
   * search (the API logs at offset 0), so later batches never count twice.
   */
  | { kind: 'search'; q: string }
  /** The home feed: pages are chained by a cursor the API issues (see `lib/home-feed.ts`). */
  | { kind: 'feed' };

/** Serialisable query for a listing — everything except `page`/`limit`. */
export type ListingFilters = Record<string, string | number | boolean | undefined>;

export interface ListingBatch {
  items: SearchView[];
  total: number;
}

/**
 * Relative `?…` href for page N of the current listing, carrying every other
 * query param through. Page 1 omits `page` so it stays the canonical URL.
 */
export function buildPageHref(
  searchParams: Record<string, string | string[] | undefined>,
  page: number,
  pathname = '',
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(searchParams)) {
    if (key === 'page') continue;
    const v = Array.isArray(value) ? value[0] : value;
    if (v) params.set(key, v);
  }
  if (page > 1) params.set('page', String(page));
  const qs = params.toString();
  // With no query left, link to the listing's own path: a bare `?` is a
  // second spelling of the canonical URL.
  return qs ? `${pathname}?${qs}` : pathname || '?';
}

/**
 * One batch of a listing, fetched with the SAME filters/sort the server used
 * for the entry page — the caller passes them through untouched so a "load
 * more" can never widen the result set to unfiltered products.
 */
export async function fetchListingBatch(
  source: ListingSource,
  filters: ListingFilters,
  page: number,
  limit: number,
): Promise<ListingBatch> {
  if (source.kind === 'category') {
    const res = await catalogApi.getCategory(source.slug, { ...filters, page, limit } as never);
    const data = res.data;
    if (!data) throw new Error('Empty category response');
    const items = Array.isArray(data.products) ? data.products : [];
    return { items, total: data.meta?.total ?? items.length };
  }
  if (source.kind === 'feed') return fetchHomeFeedPage(page) as Promise<ListingBatch>;
  if (source.kind === 'search') {
    const res = await searchApi.search(source.q, { ...filters, page, limit } as never);
    const items = res.data?.products ?? [];
    return { items, total: res.data?.total ?? items.length };
  }
  if (source.kind === 'discovery') {
    const res = await discoveryApi.getProducts(source.type, source.slug, { ...filters, page, limit } as never);
    const items = res.data ?? [];
    return { items, total: res.meta?.total ?? items.length };
  }
  const res = await catalogApi.getProducts({ ...filters, page, limit } as never);
  const items = res.data ?? [];
  return { items, total: res.meta?.total ?? items.length };
}
