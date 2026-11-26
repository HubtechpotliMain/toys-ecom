'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { SearchView } from '@repo/types';
import { trackFirstParty } from '@/lib/analytics/first-party';
import type { ListingBatch } from '@/lib/plp-pagination';

export type LoadStatus = 'idle' | 'loading' | 'error';
export type LoadTrigger = 'auto' | 'manual';

/** Automatic (scroll-triggered) batches per listing visit; after that, the button. */
export const AUTO_LOAD_BATCHES = 2;

const SNAPSHOT_TTL_MS = 30 * 60 * 1000;
const POP_WINDOW_MS = 3000;

const useIsoLayoutEffect = typeof window !== 'undefined' ? useLayoutEffect : useEffect;

// The App Router gives a mounting page no signal that it is being re-entered
// via Back/Forward, so remember the last popstate ourselves. Only a history
// traversal may restore a loaded-more snapshot — a fresh click on a category
// link must start again from the server-rendered batch.
let lastPopstateAt = 0;
let firstMountPending = true;
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    lastPopstateAt = Date.now();
  });
}

function isHistoryTraversal(): boolean {
  if (Date.now() - lastPopstateAt < POP_WINDOW_MS) return true;
  // Cross-document Back (module freshly loaded, no popstate seen).
  if (firstMountPending) {
    const nav = performance.getEntriesByType?.('navigation')?.[0] as PerformanceNavigationTiming | undefined;
    return nav?.type === 'back_forward';
  }
  return false;
}

interface Snapshot {
  items: SearchView[];
  nextPage: number;
  hasMore: boolean;
  scrollY: number;
  at: number;
}

function readSnapshot(key: string): Snapshot | null {
  try {
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    const snap = JSON.parse(raw) as Snapshot;
    return Date.now() - snap.at < SNAPSHOT_TTL_MS ? snap : null;
  } catch {
    return null;
  }
}

function writeSnapshot(key: string, snap: Snapshot) {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(snap));
  } catch {
    // Quota / private mode — losing the snapshot only costs Back-restore.
  }
}

interface Options {
  initialProducts: SearchView[];
  initialPage: number;
  limit: number;
  total: number;
  /** Identifies this exact listing (path + filters + entry page) for Back-restore. */
  storageKey: string;
  fetchBatch: (page: number) => Promise<ListingBatch>;
}

/**
 * Progressive product loading on top of a server-rendered first batch.
 *
 * Invariants: at most one request in flight (a second call is dropped, not
 * queued); a product id is never rendered twice, even if the catalogue shifts
 * between offset-paginated requests; loading stops when the last page is
 * reached or a batch comes back empty.
 */
export function useLoadMoreProducts({ initialProducts, initialPage, limit, total, storageKey, fetchBatch }: Options) {
  const [items, setItems] = useState(initialProducts);
  const [hasMore, setHasMore] = useState(initialPage * limit < total);
  const [status, setStatus] = useState<LoadStatus>('idle');
  const [nextPage, setNextPage] = useState(initialPage + 1);

  const inFlight = useRef(false);
  const mounted = useRef(true);
  const seen = useRef(new Set(initialProducts.map((p) => p.id)));
  const hasMoreRef = useRef(hasMore);
  const nextPageRef = useRef(nextPage);
  const autoLeft = useRef(AUTO_LOAD_BATCHES);
  const scrollY = useRef(0);
  const latest = useRef({ items, nextPage, hasMore });
  latest.current = { items, nextPage, hasMore };

  const loadMore = useCallback(
    async (trigger: LoadTrigger) => {
      if (inFlight.current || !hasMoreRef.current) return;
      if (trigger === 'auto') {
        if (autoLeft.current <= 0) return;
        autoLeft.current -= 1;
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
        setItems((prev) => (fresh.length ? prev.concat(fresh) : prev));
        setNextPage(page + 1);
        setHasMore(more);
        setStatus('idle');
      } catch {
        if (!mounted.current) return;
        // Never hammer a failing endpoint from the scroll observer.
        autoLeft.current = 0;
        setStatus('error');
      } finally {
        inFlight.current = false;
      }
    },
    [fetchBatch, limit],
  );

  useEffect(() => {
    mounted.current = true;
    const onScroll = () => {
      scrollY.current = window.scrollY;
    };
    const save = () => {
      const { items: list, nextPage: np, hasMore: hm } = latest.current;
      if (list.length > initialProducts.length) {
        writeSnapshot(storageKey, { items: list, nextPage: np, hasMore: hm, scrollY: scrollY.current, at: Date.now() });
      }
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('pagehide', save);
    return () => {
      mounted.current = false;
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pagehide', save);
      save();
    };
  }, [storageKey, initialProducts.length]);

  // Back/Forward: bring back what the shopper had loaded, before first paint.
  useIsoLayoutEffect(() => {
    const traversal = isHistoryTraversal();
    firstMountPending = false;
    const snap = traversal ? readSnapshot(storageKey) : null;
    try {
      window.sessionStorage.removeItem(storageKey);
    } catch {
      /* ignore */
    }
    if (!snap || snap.items[0]?.id !== initialProducts[0]?.id) return;
    seen.current = new Set(snap.items.map((p) => p.id));
    nextPageRef.current = snap.nextPage;
    hasMoreRef.current = snap.hasMore;
    autoLeft.current = 0;
    setItems(snap.items);
    setNextPage(snap.nextPage);
    setHasMore(snap.hasMore);
    requestAnimationFrame(() => window.scrollTo(0, snap.scrollY));
    // How often Back really brings the list back (target: at least 95% of Back navigations).
    trackFirstParty('nav.back_restore', { surface: 'plp', count: snap.items.length });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { items, hasMore, status, nextPage, loadMore };
}
