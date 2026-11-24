'use client';

import { useCallback, useEffect, useRef } from 'react';
import type { MouseEvent } from 'react';
import type { SearchView } from '@repo/types';
import { ProductGrid } from './ProductGrid';
import { ProductCardSkeleton, ProductGridSkeleton } from './card/ProductCardSkeleton';
import { useProductView } from '@/hooks/use-product-view';
import { useLoadMoreProducts } from '@/hooks/use-load-more-products';
import {
  buildPageHref,
  fetchListingBatch,
  type ListingFilters,
  type ListingSource,
} from '@/lib/plp-pagination';
import styles from './load-more.module.css';

interface ProductListingLoadMoreProps {
  /** The server-rendered batch for `page` — this is what crawlers and no-JS users get. */
  initialProducts: SearchView[];
  page: number;
  limit: number;
  total: number;
  source: ListingSource;
  /** Server-side filters/sort, re-sent verbatim with every batch. */
  filters: ListingFilters;
  /** Path of this listing, for stable Back-restore keys. */
  pathname: string;
  /** Raw URL query, used to build real `?page=N` links for crawlers/no-JS. */
  searchParams: Record<string, string | string[] | undefined>;
  variant?: 'boarding' | 'catalog';
}

const AUTO_LOAD_MARGIN = '0px 0px 600px 0px';

function storageKeyFor(pathname: string, searchParams: ProductListingLoadMoreProps['searchParams']) {
  const qs = Object.entries(searchParams)
    .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v] as const)
    .filter(([, v]) => v)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
  return `plp:${pathname}?${qs}`;
}

/**
 * Progressive loading for a product listing. The entry page is server-rendered
 * exactly as before (so `?page=N` stays an indexable, crawlable URL); further
 * batches are appended client-side. "Load more" is a real `<a href="?page=N+1">`
 * so crawlers and no-JS visitors still get numbered pagination.
 */
export function ProductListingLoadMore(props: ProductListingLoadMoreProps) {
  // A different listing (filter / sort / page change) is a different component
  // instance, so nothing loaded for the old one can leak into the new one.
  return <LoadMoreInner key={storageKeyFor(props.pathname, props.searchParams)} {...props} />;
}

function LoadMoreInner({
  initialProducts,
  page,
  limit,
  total,
  source,
  filters,
  pathname,
  searchParams,
  variant = 'catalog',
}: ProductListingLoadMoreProps) {
  const { view } = useProductView();
  const fetchBatch = useCallback(
    (p: number) => fetchListingBatch(source, filters, p, limit),
    [source, filters, limit],
  );
  const { items, hasMore, status, nextPage, loadMore } = useLoadMoreProducts({
    initialProducts,
    initialPage: page,
    limit,
    total,
    storageKey: storageKeyFor(pathname, searchParams),
    fetchBatch,
  });

  const sentinel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = sentinel.current;
    if (!el || !hasMore || status !== 'idle' || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore('auto');
      },
      { rootMargin: AUTO_LOAD_MARGIN },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, status, loadMore, items.length]);

  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    void loadMore('manual');
  };

  const firstShown = (page - 1) * limit + 1;
  const lastShown = firstShown + items.length - 1;
  const totalPages = Math.ceil(total / limit);
  const loading = status === 'loading';

  return (
    <>
      {page > 1 ? (
        <div className={styles.prev}>
          <a href={buildPageHref(searchParams, page - 1, pathname)} rel="prev" className={styles.button}>
            View previous products
          </a>
        </div>
      ) : null}

      <ProductGrid products={items} variant={variant} layout={view} />

      {loading ? (
        <div className={styles.skeletons} aria-hidden>
          {view === 'list' ? (
            <div className="flex flex-col gap-3">
              {[0, 1, 2].map((i) => (
                <ProductCardSkeleton key={i} />
              ))}
            </div>
          ) : (
            <ProductGridSkeleton count={4} />
          )}
        </div>
      ) : null}

      {totalPages > 1 ? (
        <div className={styles.footer}>
          <p className={styles.progress} role="status" aria-live="polite">
            {loading
              ? 'Loading more products…'
              : `Showing ${firstShown}–${lastShown} of ${total} products`}
          </p>

          {status === 'error' ? (
            <p className={styles.error} role="alert">
              Couldn&apos;t load more products.
            </p>
          ) : null}

          {hasMore ? (
            <>
              <a
                href={buildPageHref(searchParams, nextPage, pathname)}
                rel="next"
                className={styles.button}
                aria-disabled={loading}
                onClick={onClick}
              >
                {loading ? 'Loading…' : status === 'error' ? 'Try again' : 'Load more products'}
              </a>
              <div ref={sentinel} className={styles.sentinel} aria-hidden />
            </>
          ) : (
            <p className={styles.end}>You&apos;re all caught up</p>
          )}
        </div>
      ) : null}
    </>
  );
}
