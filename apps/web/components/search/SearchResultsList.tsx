'use client';

import { useCallback, type ReactNode } from 'react';
import type { SearchView } from '@repo/types';
import { ProductListingLoadMore } from '@/components/products/ProductListingLoadMore';
import { useRolloutFlag } from '@/components/flags/RolloutFlags';
import { searchApi } from '@/lib/api';
import type { ListingFilters } from '@/lib/plp-pagination';
import { rememberSearchClick } from '@/lib/search/search-attribution';

interface SearchResultsListProps {
  /** The server-rendered page of results. */
  products: SearchView[];
  page: number;
  limit: number;
  total: number;
  /** What the shopper typed: later batches ask for exactly this again. */
  query: string;
  /** What the results are for (the corrected spelling, when one was applied): used for click attribution. */
  shownQuery: string;
  /** The filters and sort the server searched with, re-sent with every batch. */
  filters: ListingFilters;
  /** The page's own URL state, for real `?page=N` links and for finding the list again on Back. */
  searchParams: Record<string, string | undefined>;
  searchId?: string;
  /** Numbered pagination, rendered on the server: shown while continuous loading is off. */
  pagination: ReactNode;
}

/**
 * The products of a search. With continuous loading on they keep arriving as
 * the shopper scrolls, exactly like a listing (same list, same Back
 * behaviour, same `?page=N` in the address bar); with it off this is the
 * page of results and the numbered pagination, as before.
 *
 * Only the first page of a search is logged as a search by the API, so the
 * batches loaded here never count as new searches. A click is reported once,
 * with its position in the whole result list.
 */
export function SearchResultsList({
  products,
  page,
  limit,
  total,
  query,
  shownQuery,
  filters,
  searchParams,
  searchId,
  pagination,
}: SearchResultsListProps) {
  const continuous = useRolloutFlag('PLP_CONTINUOUS_SCROLL');
  const onItemClick = useCallback(
    (product: SearchView, position: number) => {
      rememberSearchClick(product, shownQuery);
      void searchApi.event({ type: 'click', query: shownQuery, productId: product.id, position, surface: 'results' });
    },
    [shownQuery],
  );

  return (
    <>
      <ProductListingLoadMore
        initialProducts={products}
        page={page}
        limit={limit}
        total={total}
        source={{ kind: 'search', q: query }}
        filters={filters}
        pathname="/search"
        searchParams={searchParams}
        columns="with-sidebar"
        classic="none"
        surface="search"
        searchId={searchId}
        onItemClick={onItemClick}
      />
      {continuous ? null : pagination}
    </>
  );
}
