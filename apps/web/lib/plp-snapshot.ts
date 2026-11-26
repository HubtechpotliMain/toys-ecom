/**
 * What a shopper had loaded in a product list, kept for the Back button.
 *
 * Going to a product and coming back must land on the same card, with the
 * same products above it. The list is saved in sessionStorage when the page
 * is left and read back only on a history traversal.
 *
 * Bounded on purpose: with continuous loading a list can grow to the whole
 * catalogue, and sessionStorage has a quota (about 5 MB, shared with the rest
 * of the site). At most 300 products are kept; a deeper position restores the
 * first 300 and the shopper scrolls on from there. A full or blocked store
 * only costs the restore, never an error.
 */
import type { SearchView } from '@repo/types';

export const SNAPSHOT_TTL_MS = 30 * 60 * 1000;
export const SNAPSHOT_MAX_ITEMS = 300;

export interface ListSnapshot {
  items: SearchView[];
  nextPage: number;
  hasMore: boolean;
  /** Page of the first product in `items`. */
  startPage: number;
  batches: Array<{ page: number; index: number }>;
  scrollY: number;
  /**
   * The product the shopper tapped, and how far from the top of the screen
   * it was. Back puts THAT product back in the same place. A pixel offset
   * alone cannot: rows above that have not been drawn yet only have an
   * estimated height, so the same offset lands on a different product.
   */
  anchor?: { index: number; top: number };
  at: number;
}

type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

function storage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

/**
 * Cut a list to whole pages within the cap, so the page arithmetic of the
 * restored list stays true (the next page to fetch follows the last kept one).
 */
export function capSnapshot(
  snap: Omit<ListSnapshot, 'at'>,
  limit: number,
  maxItems: number = SNAPSHOT_MAX_ITEMS,
): Omit<ListSnapshot, 'at'> {
  if (snap.items.length <= maxItems || limit <= 0) return snap;
  const pagesKept = Math.max(1, Math.floor(maxItems / limit));
  // Keep batches that end within the cap: a batch may hold fewer than `limit`
  // products when duplicates were dropped, so cut on a batch boundary.
  const sorted = [...snap.batches].sort((a, b) => a.index - b.index);
  const keptBatches = sorted.filter((b) => b.page < snap.startPage + pagesKept);
  const next = sorted.find((b) => b.page >= snap.startPage + pagesKept);
  const cut = next ? next.index : Math.min(snap.items.length, pagesKept * limit);
  return {
    ...snap,
    items: snap.items.slice(0, cut),
    batches: keptBatches.length ? keptBatches : [{ page: snap.startPage, index: 0 }],
    nextPage: snap.startPage + pagesKept,
    hasMore: true,
  };
}

export function writeListSnapshot(
  key: string,
  snap: Omit<ListSnapshot, 'at'> & { limit: number },
  store: StorageLike | null = storage(),
): boolean {
  if (!store) return false;
  const { limit, ...rest } = snap;
  // Try the capped list, then smaller ones: a nearly full store may still take a shorter list.
  for (const max of [SNAPSHOT_MAX_ITEMS, 120, limit]) {
    try {
      store.setItem(key, JSON.stringify({ ...capSnapshot(rest, limit, max), at: Date.now() }));
      return true;
    } catch {
      /* quota or private mode: try smaller, then give up */
    }
  }
  try {
    store.removeItem(key);
  } catch {
    /* ignore */
  }
  return false;
}

export function readListSnapshot(key: string, store: StorageLike | null = storage(), now: number = Date.now()): ListSnapshot | null {
  if (!store) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const snap = JSON.parse(raw) as Partial<ListSnapshot>;
    if (!Array.isArray(snap.items) || !snap.items.length || typeof snap.at !== 'number') return null;
    if (now - snap.at >= SNAPSHOT_TTL_MS) return null;
    const startPage = typeof snap.startPage === 'number' ? snap.startPage : 1;
    return {
      items: snap.items,
      nextPage: typeof snap.nextPage === 'number' ? snap.nextPage : startPage + 1,
      hasMore: snap.hasMore === true,
      startPage,
      batches: Array.isArray(snap.batches) && snap.batches.length ? snap.batches : [{ page: startPage, index: 0 }],
      scrollY: typeof snap.scrollY === 'number' ? snap.scrollY : 0,
      anchor:
        snap.anchor && Number.isInteger(snap.anchor.index) && snap.anchor.index >= 0 && Number.isFinite(snap.anchor.top)
          ? { index: snap.anchor.index, top: snap.anchor.top }
          : undefined,
      at: snap.at,
    };
  } catch {
    return null;
  }
}
