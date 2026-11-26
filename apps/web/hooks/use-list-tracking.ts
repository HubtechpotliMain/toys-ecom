'use client';

import { useCallback, useEffect, useRef, type MouseEvent, type RefObject } from 'react';
import type { SearchView } from '@repo/types';
import { trackFirstParty } from '@/lib/analytics/first-party';
import type { BatchMark } from '@/hooks/use-load-more-products';

interface Options {
  /** Element whose first child is the grid; the grid's children are the cards, in order. */
  wrap: RefObject<HTMLElement | null>;
  items: SearchView[];
  batches: BatchMark[];
  /** 1-based position of `items[0]` in the whole listing. */
  firstPosition: number;
  /** Which list this is: a category slug, or a rail name. Not used for search results. */
  listId?: string;
  /** Where the list is. Search results carry the search's id instead of a list id. */
  surface?: 'plp' | 'search' | 'home_feed';
  searchId?: string;
  /** Called with the product and its position in the whole list when one is opened. */
  onItemClick?: (product: SearchView, position: number) => void;
  total: number;
  /** When given, the address bar follows the batch being looked at (`?page=N`). */
  hrefForPage?: (page: number) => string;
}

/** A batch counts as seen once its first card has been at least half on screen for a second. */
const SEEN_RATIO = 0.5;
const SEEN_MS = 1000;
const MAX_IDS = 48;

/**
 * What a product list reports about itself, and nothing more than ids,
 * positions and counts (see `lib/analytics/first-party.ts`):
 *  - `list.impression` when a batch is really looked at, once per batch;
 *  - `list.click` with the product's position in the whole listing.
 * It also keeps `?page=N` in the address bar in step with the batch on
 * screen, with `history.replaceState`: no navigation, no new history entry,
 * so Back still leaves the list in one step.
 *
 * One observer, watching only the first card of each batch.
 */
export function useListTracking({
  wrap,
  items,
  batches,
  firstPosition,
  listId,
  total,
  hrefForPage,
  surface = 'plp',
  searchId,
  onItemClick,
}: Options) {
  const state = useRef({ items, batches, firstPosition, listId, total, hrefForPage, surface, searchId, onItemClick });
  state.current = { items, batches, firstPosition, listId, total, hrefForPage, surface, searchId, onItemClick };
  const reported = useRef(new Set<number>());

  useEffect(() => {
    const cards = wrap.current?.firstElementChild?.children;
    if (!cards || typeof IntersectionObserver === 'undefined') return;
    const pageOf = new Map<Element, BatchMark>();
    const timers = new Map<number, ReturnType<typeof setTimeout>>();
    /** Cards that have been on screen since the observer was wired. */
    const wasVisible = new Set<Element>();

    const report = (mark: BatchMark) => {
      const now = state.current;
      if (reported.current.has(mark.page)) return;
      reported.current.add(mark.page);
      const sorted = [...now.batches].sort((a, b) => a.index - b.index);
      const next = sorted.find((b) => b.index > mark.index);
      const batch = now.items.slice(mark.index, next ? next.index : now.items.length);
      trackFirstParty('list.impression', {
        surface: now.surface,
        listId: now.listId,
        searchId: now.searchId,
        page: mark.page,
        position: now.firstPosition + mark.index,
        count: batch.length,
        total: now.total,
        productIds: batch.slice(0, MAX_IDS).map((p) => p.id),
      });
    };

    const showPage = (page: number) => {
      const href = state.current.hrefForPage?.(page);
      if (!href) return;
      const target = new URL(href, window.location.href);
      if (target.pathname + target.search === window.location.pathname + window.location.search) return;
      try {
        // Keep the router's own state object: this only renames the current entry.
        window.history.replaceState(window.history.state, '', target.pathname + target.search + window.location.hash);
      } catch {
        /* a sandboxed frame may refuse; the list still works */
      }
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const mark = pageOf.get(entry.target);
          if (!mark) continue;
          if (entry.isIntersecting) {
            wasVisible.add(entry.target);
            showPage(mark.page);
            if (entry.intersectionRatio >= SEEN_RATIO && !reported.current.has(mark.page) && !timers.has(mark.page)) {
              timers.set(mark.page, setTimeout(() => report(mark), SEEN_MS));
            }
          } else {
            const pending = timers.get(mark.page);
            if (pending) {
              clearTimeout(pending);
              timers.delete(mark.page);
            }
            // The card left through the BOTTOM of the screen: the shopper scrolled back up into the batch before it.
            // Only a card that WAS on screen can leave it: the observer's first report lists every batch
            // further down the page as "not visible", and after a Back-restore there are several.
            const rootBottom = entry.rootBounds?.bottom ?? window.innerHeight;
            if (wasVisible.has(entry.target) && entry.boundingClientRect.top >= rootBottom) {
              const sorted = [...state.current.batches].sort((a, b) => a.index - b.index);
              const before = sorted.filter((b) => b.index < mark.index).pop();
              if (before) showPage(before.page);
            }
          }
        }
      },
      { threshold: [0, SEEN_RATIO] },
    );
    for (const mark of batches) {
      const card = cards[mark.index];
      if (!card) continue;
      pageOf.set(card, mark);
      observer.observe(card);
    }
    return () => {
      observer.disconnect();
      for (const t of timers.values()) clearTimeout(t);
    };
    // Re-wire only when a batch is added (or the list is restored): `state` carries the rest.
  }, [batches, wrap]);

  return useCallback((e: MouseEvent<HTMLElement>) => {
    // A right-click opens a menu, not the product. (A middle-click opens it in a new tab, and counts.)
    if (e.button === 2) return;
    const link = (e.target as HTMLElement).closest?.('a[href*="/products/"]');
    if (!link) return;
    let slug = '';
    try {
      slug = decodeURIComponent(new URL(link.getAttribute('href') ?? '', window.location.origin).pathname.split('/products/')[1]?.split('/')[0] ?? '');
    } catch {
      return;
    }
    const now = state.current;
    const index = now.items.findIndex((p) => p.slug === slug);
    if (index < 0) return;
    const position = now.firstPosition + index;
    trackFirstParty('list.click', {
      surface: now.surface,
      listId: now.listId,
      searchId: now.searchId,
      productId: now.items[index]!.id,
      position,
    });
    now.onItemClick?.(now.items[index]!, position);
  }, []);
}
