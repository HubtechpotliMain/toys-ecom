'use client';

import { startTransition, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SearchView } from '@repo/types';
import { trackFirstParty } from '@/lib/analytics/first-party';
import type { ListingBatch } from '@/lib/plp-pagination';
import { readListSnapshot, writeListSnapshot } from '@/lib/plp-snapshot';

export type LoadStatus = 'idle' | 'loading' | 'error';
export type LoadTrigger = 'auto' | 'manual';

/** Automatic (scroll-triggered) batches per listing visit in the classic mode; after that, the button. */
export const AUTO_LOAD_BATCHES = 2;
/** Continuous mode: automatic retries after a failed batch, 1 s, 2 s and 4 s apart. Then the shopper decides. */
export const AUTO_RETRIES = 3;
const RETRY_BASE_MS = 1000;

const POP_WINDOW_MS = 3000;

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

// The App Router gives a mounting page no signal that it is being re-entered
// via Back/Forward, so remember the last popstate ourselves. Only a history
// traversal may restore a loaded-more snapshot — a fresh click on a category
// link must start again from the server-rendered batch.
let lastPopstateAt = 0;
let lastPopstatePath = '';
let firstMountPending = true;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    lastPopstateAt = Date.now();
    // By now the address bar shows where the Back/Forward landed.
    lastPopstatePath = window.location.pathname;
  });
}

export function isHistoryTraversal(): boolean {
  // The traversal must have landed on THIS page. Closing the search overlay
  // on a product page is also a popstate; a category link clicked right
  // after it is a fresh visit, not a return.
  if (Date.now() - lastPopstateAt < POP_WINDOW_MS && lastPopstatePath === window.location.pathname) return true;
  // Cross-document Back (module freshly loaded, no popstate seen).
  if (firstMountPending) {
    const nav = performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
    return nav?.type === 'back_forward';
  }
  return false;
}

/** Where one loaded batch starts in the list: its page number and the index of its first product. */
export interface BatchMark {
  page: number;
  index: number;
}

interface Options {
  initialProducts: SearchView[];
  initialPage: number;
  limit: number;
  total: number;
  /**
   * Identifies this listing (path + filters, NOT the page) for Back-restore.
   * The page is left out because continuous loading rewrites `?page=N` as the
   * shopper scrolls: Back must find the snapshot whichever page the URL says.
   */
  storageKey: string;
  fetchBatch: (page: number) => Promise<ListingBatch>;
  /** The card element at a position in the list: lets Back return to the product that was tapped. */
  cardAt?: (index: number) => Element | null | undefined;
  /**
   * Continuous loading (`PLP_CONTINUOUS_SCROLL`): no cap on automatic batches,
   * and a failed batch retries by itself a few times. Off = the classic two
   * automatic batches and then a "Load more" button.
   */
  continuous?: boolean;
}

/**
 * Progressive product loading on top of a server-rendered first batch.
 *
 * Invariants: at most one request in flight (a second call is dropped, not
 * queued); a product id is never rendered twice, even if the catalogue shifts
 * between offset-paginated requests; loading stops when the last page is
 * reached or a batch comes back empty.
 */
export function useLoadMoreProducts({ initialProducts, initialPage, limit, total, storageKey, fetchBatch, cardAt, continuous = false }: Options) {
  const [items, setItems] = useState(initialProducts);
  const [hasMore, setHasMore] = useState(initialPage * limit < total);
  const [status, setStatus] = useState<LoadStatus>('idle');
  const [nextPage, setNextPage] = useState(initialPage + 1);
  /** Page of the first product shown: the entry page, or an earlier one after a Back-restore. */
  const [startPage, setStartPage] = useState(initialPage);
  const [batches, setBatches] = useState<BatchMark[]>([{ page: initialPage, index: 0 }]);
  /** How many products the latest batch added: announced to screen readers. */
  const [lastAdded, setLastAdded] = useState(0);

  const inFlight = useRef(false);
  const mounted = useRef(true);
  const seen = useRef(new Set(initialProducts.map((p) => p.id)));
  const hasMoreRef = useRef(hasMore);
  const nextPageRef = useRef(nextPage);
  const autoLeft = useRef(AUTO_LOAD_BATCHES);
  const failures = useRef(0);
  const retryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const continuousRef = useRef(continuous);
  continuousRef.current = continuous;
  const scrollY = useRef(0);
  const anchor = useRef<{ index: number; top: number } | undefined>(undefined);
  const cardAtRef = useRef(cardAt);
  cardAtRef.current = cardAt;
  /** Call when a product is tapped: its position in the list and its distance from the top of the screen. */
  const rememberAnchor = useCallback((index: number, top: number) => {
    anchor.current = { index, top };
  }, []);
  const latest = useRef({ items, nextPage, hasMore, startPage, batches });
  latest.current = { items, nextPage, hasMore, startPage, batches };

  const loadMore = useCallback(
    async (trigger: LoadTrigger) => {
      if (inFlight.current || !hasMoreRef.current) return;
      if (trigger === 'auto' && !continuousRef.current) {
        if (autoLeft.current <= 0) return;
        autoLeft.current -= 1;
      }
      // The shopper asked: start the automatic retries afresh.
      if (trigger === 'manual') failures.current = 0;
      // After a failure, scrolling must not hammer the endpoint: only the
      // timed retries below (or a tap) try again.
      else if (failures.current > 0 && retryTimer.current) return;
      if (retryTimer.current) {
        clearTimeout(retryTimer.current);
        retryTimer.current = null;
      }
      inFlight.current = true;
      setStatus('loading');
      const page = nextPageRef.current;
      try {
        const batch = await fetchBatch(page);
        if (!mounted.current) return;
        const fresh = batch.items.filter((p) => !seen.current.has(p.id));
        for (const p of fresh) seen.current.add(p.id);
        const more = batch.items.length > 0 && page * limit < batch.total;
        nextPageRef.current = page + 1;
        hasMoreRef.current = more;
        failures.current = 0;
        // Appending 40 cards is a big render; keep it interruptible so a tap
        // or a scroll that happens meanwhile is handled first.
        startTransition(() => {
          setItems((prev) => {
            if (!fresh.length) return prev;
            setBatches((marks) => (marks.some((m) => m.page === page) ? marks : marks.concat({ page, index: prev.length })));
            return prev.concat(fresh);
          });
          setLastAdded(fresh.length);
          setNextPage(page + 1);
          setHasMore(more);
          setStatus('idle');
        });
      } catch {
        if (!mounted.current) return;
        // Never hammer a failing endpoint from the scroll observer.
        autoLeft.current = 0;
        failures.current += 1;
        setStatus('error');
        if (continuousRef.current && failures.current <= AUTO_RETRIES) {
          const delay = RETRY_BASE_MS * 2 ** (failures.current - 1);
          retryTimer.current = setTimeout(() => {
            retryTimer.current = null;
            void loadMoreRef.current('auto');
          }, delay);
        }
      } finally {
        inFlight.current = false;
      }
    },
    [fetchBatch, limit],
  );
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;

  useEffect(() => {
    mounted.current = true;
    const onScroll = () => {
      scrollY.current = window.scrollY;
    };
    const save = () => {
      const now = latest.current;
      if (now.items.length > initialProducts.length) {
        writeListSnapshot(storageKey, { ...now, scrollY: scrollY.current, anchor: anchor.current, limit });
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      mounted.current = false;
      if (retryTimer.current) clearTimeout(retryTimer.current);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [storageKey, initialProducts.length, limit]);

  // Back/Forward: bring back what the shopper had loaded, before first paint.
  useIsoLayoutEffect(() => {
    const traversal = isHistoryTraversal();
    firstMountPending = false;
    const snap = traversal ? readListSnapshot(storageKey) : null;
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
    // The snapshot must be of THIS list: it has to contain the product the
    // server just rendered first. (With continuous loading the URL may say
    // page 3 while the snapshot starts at page 1.)
    const first = initialProducts[0]?.id;
    if (!snap || !first || !snap.items.some((p) => p.id === first)) return;
    seen.current = new Set(snap.items.map((p) => p.id));
    nextPageRef.current = snap.nextPage;
    hasMoreRef.current = snap.hasMore;
    autoLeft.current = 0;
    setItems(snap.items);
    setNextPage(snap.nextPage);
    setHasMore(snap.hasMore);
    setStartPage(snap.startPage);
    setBatches(snap.batches);
    requestAnimationFrame(() => {
      // Back to the product they tapped, where it was on the screen. If that
      // card is not there (the list was cut to fit storage), the old offset.
      const card = snap.anchor && snap.anchor.index < snap.items.length ? cardAtRef.current?.(snap.anchor.index) : null;
      if (card) window.scrollTo(0, Math.max(0, window.scrollY + card.getBoundingClientRect().top - snap.anchor!.top));
      else window.scrollTo(0, snap.scrollY);
    });
    // How often Back really brings the list back (target: at least 95% of Back navigations).
    trackFirstParty('nav.back_restore', { surface: 'plp', count: snap.items.length });
  }, []);

  return { items, hasMore, status, nextPage, startPage, batches, lastAdded, loadMore, rememberAnchor };
}
