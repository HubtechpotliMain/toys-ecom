'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { MouseEvent } from 'react';
import type { SearchView } from '@repo/types';
import { ProductGrid } from './ProductGrid';
import { BackToTop } from './BackToTop';
import { useRolloutFlag } from '@/components/flags/RolloutFlags';
import { useProductView } from '@/hooks/use-product-view';
import { useLoadMoreProducts } from '@/hooks/use-load-more-products';
import { useListTracking } from '@/hooks/use-list-tracking';
import {
  buildPageHref,
  fetchListingBatch,
  type ListingFilters,
  type ListingSource,
} from '@/lib/plp-pagination';
import { canPrefetch } from '@/lib/network';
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
  /**
   * `false` for a page whose server render has no `?page=N` (brand, age and
   * interest pages). Such a page keeps exactly today's fixed first batch
   * unless continuous loading is on; then the rest arrives on scroll, with a
   * button (not a page link) as the fallback and no URL rewriting.
   */
  paged?: boolean;
  /** Name of this list in analytics (a slug). Defaults to the category slug. */
  listId?: string;
  /** Passed to the grid: `roomy` on the age and interest pages. */
  gap?: 'default' | 'roomy';
  /** Passed to the grid: the search page shares its row with a filter column. */
  columns?: 'default' | 'with-sidebar';
  /**
   * What the list does while continuous loading is off. `load-more` (the
   * listings): two automatic batches, then a "Load more" link. `none` (search
   * results): nothing; the page keeps its own numbered pagination.
   */
  classic?: 'load-more' | 'none';
  /** Search results: events carry the search's id (never its words) instead of a list id. */
  surface?: 'plp' | 'search' | 'home_feed';
  /** Load continuously whatever the listings' own rollout flag says (the home feed has its own flag). */
  always?: boolean;
  searchId?: string;
  /** Called when a product in the list is opened, with its position in the whole list. */
  onItemClick?: (product: SearchView, position: number) => void;
}

/** How far above the screen the end of the list still counts as reached (see `endInView`). */
const PAST_THE_END = '1000000px';
/** Classic mode: start the next batch when the button is within 600px of the screen. */
const AUTO_LOAD_MARGIN = '0px 0px 600px 0px';
/**
 * Continuous mode: start about a screen and a half before the shopper reaches
 * the end (not early on Save-Data or 2G).
 *
 * The top margin is the height of the placeholders: once the last product
 * has scrolled off the TOP of the screen (a fling, the End key) it still
 * counts as reached while the shopper is looking at placeholders. With no
 * top margin the list never loaded again from there (measured: stuck at 47
 * and 80 products). With an unlimited one it never STOPPED: a shopper
 * reading the footer got 334 products loaded underneath them in a minute.
 * Past the placeholders, at the footer, loading waits for them.
 */
const loadMargin = (placeholdersPx: number, early: boolean) => `${Math.max(0, Math.round(placeholdersPx))}px 0px ${early ? '150%' : '0px'} 0px`;
const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

function queryKey(searchParams: ProductListingLoadMoreProps['searchParams'], withPage: boolean) {
  return Object.entries(searchParams)
    .map(([k, v]) => [k, Array.isArray(v) ? v[0] : v] as const)
    .filter(([k, v]) => v && (withPage || k !== 'page'))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([k, v]) => `${k}=${v}`)
    .join('&');
}

/**
 * Progressive loading for a product listing. The entry page is server-rendered
 * exactly as before (so `?page=N` stays an indexable, crawlable URL); further
 * batches are appended client-side. "Load more" is a real `<a href="?page=N+1">`
 * so crawlers and no-JS visitors still get numbered pagination.
 *
 * With `PLP_CONTINUOUS_SCROLL` on, batches keep arriving as the shopper
 * scrolls (no button to tap), and the page is built so that never costs them
 * their place, their footer or their Back button: see `Continuous` below.
 */
export function ProductListingLoadMore(props: ProductListingLoadMoreProps) {
  const flagOn = useRolloutFlag('PLP_CONTINUOUS_SCROLL');
  const continuous = props.always === true || flagOn;
  // A different listing (filter / sort / page change) is a different component
  // instance, so nothing loaded for the old one can leak into the new one.
  // The flag is NOT part of the key: in a percentage rollout it switches on a
  // moment after first paint, and the cards already on the page must stay.
  return (
    <LoadMoreInner
      key={`plp:${props.pathname}?${queryKey(props.searchParams, true)}`}
      {...props}
      continuous={continuous}
    />
  );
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
  paged = true,
  listId: listIdProp,
  gap,
  columns,
  classic = 'load-more',
  surface = 'plp',
  searchId,
  onItemClick,
  continuous,
}: ProductListingLoadMoreProps & { continuous: boolean }) {
  // A page with no `?page=N`, and one that keeps its own pagination, load
  // nothing more until continuous loading is on.
  const active = (paged && classic === 'load-more') || continuous;
  const preferred = useProductView().view;
  // Only the paged listings have the grid/list switch on the page.
  const view = paged ? preferred : 'grid';
  const fetchBatch = useCallback(
    (p: number) => fetchListingBatch(source, filters, p, limit),
    [source, filters, limit],
  );
  const gridWrap = useRef<HTMLDivElement>(null);
  const endBlock = useRef<HTMLDivElement>(null);
  /**
   * Has the shopper reached the end of the list: its last line is on screen,
   * or they are past it, inside the footer (2,400px tall on a phone)?
   */
  const endInView = useRef(false);
  const [atEnd, setAtEnd] = useState(false);
  /** Continuous mode: are placeholders for the next batch held at the end of the grid? */
  const [tail, setTail] = useState(true);
  const cardAt = useCallback((index: number) => gridWrap.current?.firstElementChild?.children[index], []);
  const { items, hasMore, status, nextPage, startPage, batches, lastAdded, loadMore, rememberAnchor } = useLoadMoreProducts({
    initialProducts,
    initialPage: page,
    limit,
    total,
    // Continuous: no page in the key, because it rewrites `?page=N` and Back must still find the list.
    // Classic: each `?page=N` is its own history entry with its own list, as before.
    storageKey: `plp:${pathname}?${queryKey(searchParams, !continuous)}`,
    fetchBatch,
    cardAt,
    continuous,
  });

  const sentinel = useRef<HTMLDivElement>(null);
  const loading = status === 'loading';

  // Declared before the load trigger below so its observer is created first.
  const hrefForPage = useCallback((p: number) => buildPageHref(searchParams, p, pathname), [searchParams, pathname]);
  const listId =
    surface === 'search' ? undefined : (listIdProp ?? (source.kind === 'category' ? source.slug : 'all-products')).toLowerCase();
  const onListClick = useListTracking({
    wrap: gridWrap,
    items,
    batches,
    firstPosition: (startPage - 1) * limit + 1,
    listId,
    surface,
    searchId,
    onItemClick,
    total,
    // Keep the address bar on the batch being looked at, so a shared or
    // reloaded link opens near the same products. Only when continuous: the
    // classic mode has a visible page link instead.
    hrefForPage: continuous && paged ? hrefForPage : undefined,
  });

  // What triggers the next batch: in classic mode the footer sentinel; in
  // continuous mode the last product already on the page, watched from a
  // screen and a half away so the batch is usually there before the shopper is.
  useEffect(() => {
    if (!active || !hasMore || status !== 'idle' || typeof IntersectionObserver === 'undefined') return;
    // A batch has landed with the shopper at the end of the list: from there
    // the way on is the button, until they scroll back up into the products.
    // Loading by itself would put placeholders between them and the footer.
    if (continuous && !tail) return;
    const cards = gridWrap.current?.firstElementChild?.children;
    const lastCard = cards ? cards[items.length - 1] : undefined;
    const target = continuous ? (lastCard ?? sentinel.current) : sentinel.current;
    if (!target) return;
    // How tall the placeholders after the last product are, right now.
    const lastCell = cards && cards.length > items.length ? cards[cards.length - 1] : undefined;
    const placeholdersPx = lastCard && lastCell ? lastCell.getBoundingClientRect().bottom - lastCard.getBoundingClientRect().bottom : 0;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) void loadMore('auto');
      },
      { rootMargin: continuous ? loadMargin(placeholdersPx, canPrefetch()) : AUTO_LOAD_MARGIN },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, [active, hasMore, status, loadMore, items.length, continuous, tail]);

  // The end of the list on screen means the shopper is at (or next to) the
  // footer. A batch that lands then replaces its placeholders with products,
  // one for one; adding placeholders for the batch AFTER it would push the
  // footer down while it is being read. They are held back until the shopper
  // scrolls up into the list again.
  useEffect(() => {
    const el = endBlock.current;
    if (!continuous || !el || typeof IntersectionObserver === 'undefined') return;
    // The area watched reaches up without limit: "on screen or anywhere above
    // it" is one condition, and holds however fast the shopper got there.
    const observer = new IntersectionObserver(
      (entries) => {
        endInView.current = entries.some((e) => e.isIntersecting);
        setAtEnd(endInView.current);
        if (!endInView.current) setTail(true);
      },
      { rootMargin: `${PAST_THE_END} 0px 0px 0px` },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [continuous, active, hasMore]);
  // Before paint, in the same frame the batch lands in.
  useIsoLayoutEffect(() => {
    if (continuous && endInView.current) setTail(false);
  }, [items.length, continuous]);

  // A tap on a product: note which card it was and where it sat on the
  // screen, so Back can put that same product back in the same place.
  const onGridClick = (e: MouseEvent<HTMLElement>) => {
    onListClick(e);
    const cards = gridWrap.current?.firstElementChild?.children;
    if (!cards) return;
    for (let i = 0; i < items.length && i < cards.length; i++) {
      if (cards[i]!.contains(e.target as Node)) {
        rememberAnchor(i, cards[i]!.getBoundingClientRect().top);
        break;
      }
    }
  };

  const onClick = (e: MouseEvent<HTMLElement>) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    void loadMore('manual');
  };

  const firstShown = (startPage - 1) * limit + 1;
  const lastShown = firstShown + items.length - 1;
  // The count can be stale by a product or two; never say "1–12 of 8".
  const shownTotal = Math.max(total, lastShown);
  const totalPages = Math.ceil(total / limit);
  // The cards still to come hold their place inside the grid, so the batch
  // lands exactly where the skeletons were and nothing below (the footer above
  // all) is pushed down while it is on screen. Continuous: always, so the
  // footer is never in reach of a landing batch. Classic: while one is loading.
  const pendingCount =
    active && hasMore && ((continuous && tail) || loading) ? Math.max(0, Math.min(limit, total - lastShown)) : 0;
  // At the end with nothing loading: nothing will load by itself there, so the way on is a real, visible button.
  const paused = continuous && atEnd && !loading && status !== 'error';

  const nextLabel = loading ? 'Loading…' : status === 'error' ? 'Try again' : 'Load more products';

  return (
    <>
      {active && paged && startPage > 1 ? (
        <div className={styles.prev}>
          <a href={buildPageHref(searchParams, startPage - 1, pathname)} rel="prev" className={styles.button}>
            View previous products
          </a>
        </div>
      ) : null}

      {active && continuous && hasMore ? (
        // Keyboard and screen-reader users must not have to walk every product to reach the footer.
        <a href="#after-products" className={styles.skip}>
          Skip product list
        </a>
      ) : null}

      {/* Delegated click listener for analytics only; the links inside are the interactive elements. */}
      <div ref={gridWrap} onClick={onGridClick} onAuxClick={onListClick}>
        <ProductGrid products={items} variant={variant} layout={view} gap={gap} columns={columns} pendingCount={pendingCount} />
      </div>

      {active && totalPages > 1 ? (
        <div ref={endBlock} className={styles.footer} id="after-products" tabIndex={-1}>
          {/* Continuous: the line below announces each batch, so this one stays quiet (one voice, not two). */}
          <p className={styles.progress} {...(continuous ? {} : { role: 'status', 'aria-live': 'polite' as const })}>
            {loading
              ? 'Loading more products…'
              : `Showing ${firstShown}–${lastShown} of ${shownTotal} products`}
          </p>
          {continuous ? (
            // Says what just happened, once per batch, without moving focus.
            <p className="sr-only" role="status" aria-live="polite">
              {lastAdded > 0 && !loading ? `${lastAdded} more toys loaded.` : ''}
            </p>
          ) : null}

          {status === 'error' ? (
            <p className={styles.error} role="alert">
              Couldn&apos;t load more products.{continuous ? ' Check your connection and try again.' : ''}
            </p>
          ) : null}

          {hasMore ? (
            <>
              {paged ? (
                <a
                  href={buildPageHref(searchParams, nextPage, pathname)}
                  rel="next"
                  // Continuous: the link stays for crawlers and for a failed load, but is not shown as the way forward.
                  className={continuous && status !== 'error' && !paused ? styles.quietNext : styles.button}
                  aria-disabled={loading}
                  onClick={onClick}
                >
                  {nextLabel}
                </a>
              ) : (
                // No `?page=N` exists for this page, so this must not be a link.
                <button
                  type="button"
                  className={status !== 'error' && !paused ? styles.quietNext : styles.button}
                  disabled={loading}
                  onClick={onClick}
                >
                  {nextLabel}
                </button>
              )}
              <div ref={sentinel} className={styles.sentinel} aria-hidden />
            </>
          ) : (
            <p className={styles.end}>{continuous ? 'Aapne sab dekh liya! That is every toy in this list.' : "You're all caught up"}</p>
          )}
        </div>
      ) : null}

      {active && continuous ? <BackToTop /> : null}
    </>
  );
}
