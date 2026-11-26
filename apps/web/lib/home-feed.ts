import type { CardView } from '@repo/types';
import { apiFetch } from './api-client';

/** One page of the home feed (`GET /v1/feed/home`). */
export interface HomeFeedPage {
  items: CardView[];
  /** Hand back to get the next page; null at the end. Opaque: never built or read here. */
  nextCursor: string | null;
  total: number;
  /** True only when the order really leans on what this shopper viewed. */
  personalised: boolean;
}

export const HOME_FEED_PAGE_SIZE = 24;

/**
 * `personal`: send only when the shopper has agreed to personalisation. The
 * API then reads their own viewing history (found by the session or the
 * guest id header, never by anything in this URL).
 */
export function fetchHomeFeed(options: { cursor?: string | null; personal: boolean; signal?: AbortSignal }) {
  return apiFetch<HomeFeedPage>('/feed/home', {
    params: {
      cursor: options.cursor ?? undefined,
      limit: HOME_FEED_PAGE_SIZE,
      personal: options.personal ? 1 : undefined,
    },
    signal: options.signal,
  });
}

/**
 * The feed is read one page after another, each needing the cursor the page
 * before it returned. The list component asks for "page 3"; this remembers
 * which cursor that is. Kept for the tab's session so that Back, which
 * restores the pages already loaded, can go on from where they ended.
 */
const STORE_KEY = 'kj:home-feed:cursors';
type CursorBook = { personal: boolean; byPage: Record<string, string | null> };

function readBook(): CursorBook | null {
  try {
    const raw = window.sessionStorage.getItem(STORE_KEY);
    const book = raw ? (JSON.parse(raw) as CursorBook) : null;
    return book && typeof book === 'object' && book.byPage && typeof book.byPage === 'object' ? book : null;
  } catch {
    return null;
  }
}

function writeBook(book: CursorBook) {
  try {
    window.sessionStorage.setItem(STORE_KEY, JSON.stringify(book));
  } catch {
    /* private mode or full: the feed still works until the tab is left */
  }
}

let book: CursorBook | null = null;

const FIRST_KEY = 'kj:home-feed:first';
const FIRST_TTL_MS = 30 * 60 * 1000;

/** Start a feed from its first page (called with the page the section itself fetched). */
export function startHomeFeed(personal: boolean, first: HomeFeedPage) {
  book = { personal, byPage: { '2': first.nextCursor } };
  writeBook(book);
  try {
    window.sessionStorage.setItem(FIRST_KEY, JSON.stringify({ personal, at: Date.now(), page: first }));
  } catch {
    /* without it, Back simply fetches the first page again */
  }
}

/**
 * The first page as it was last shown in this tab, for coming Back to the
 * home page: the section can then be rebuilt at once, and the list restores
 * the pages loaded after it and the product the shopper left from.
 */
export function storedFirstPage(personal: boolean, now: number = Date.now()): HomeFeedPage | null {
  try {
    const raw = window.sessionStorage.getItem(FIRST_KEY);
    const stored = raw ? (JSON.parse(raw) as { personal: boolean; at: number; page: HomeFeedPage }) : null;
    if (!stored || stored.personal !== personal || now - stored.at > FIRST_TTL_MS) return null;
    return Array.isArray(stored.page?.items) && stored.page.items.length > 0 ? stored.page : null;
  } catch {
    return null;
  }
}

/**
 * Page `page` (2 or later) of the feed that `startHomeFeed` began. Rejects
 * when the chain is broken (no cursor known for that page): the list then
 * shows its "Try again" state rather than a wrong page.
 */
export async function fetchHomeFeedPage(page: number): Promise<{ items: CardView[]; total: number }> {
  book ??= typeof window === 'undefined' ? null : readBook();
  const cursor = book?.byPage[String(page)];
  if (!book || cursor === undefined) throw new Error('home feed: no cursor for this page');
  // The end was reached on the page before.
  if (cursor === null) return { items: [], total: 0 };
  const res = await fetchHomeFeed({ cursor, personal: book.personal });
  const data = res.data;
  if (!data) throw new Error('home feed: empty response');
  book.byPage[String(page + 1)] = data.nextCursor;
  writeBook(book);
  return { items: data.items, total: data.total };
}

/** For tests. */
export function resetHomeFeed() {
  book = null;
}
