// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.fn();
vi.mock('../api-client', () => ({ apiFetch: (...a: unknown[]) => apiFetch(...a) }));

import { fetchHomeFeed, fetchHomeFeedPage, HOME_FEED_PAGE_SIZE, resetHomeFeed, startHomeFeed, storedFirstPage, type HomeFeedPage } from '../home-feed';

const page = (from: number, nextCursor: string | null): HomeFeedPage => ({
  items: Array.from({ length: 3 }, (_, i) => ({ id: `p${from + i}` }) as never),
  nextCursor,
  total: 9,
  personalised: false,
});

beforeEach(() => {
  apiFetch.mockReset();
  window.sessionStorage.clear();
  resetHomeFeed();
});

describe('home feed requests', () => {
  it('asks for the first page with no cursor, and says "personal" only when told to', async () => {
    apiFetch.mockResolvedValue({ data: page(1, 'c2') });
    await fetchHomeFeed({ personal: false });
    expect(apiFetch).toHaveBeenLastCalledWith('/feed/home', { params: { cursor: undefined, limit: HOME_FEED_PAGE_SIZE, personal: undefined }, signal: undefined });
    await fetchHomeFeed({ personal: true, cursor: 'c2' });
    expect(apiFetch).toHaveBeenLastCalledWith('/feed/home', { params: { cursor: 'c2', limit: HOME_FEED_PAGE_SIZE, personal: 1 }, signal: undefined });
  });

  it('puts nothing about the shopper in the request: a cursor, a size and one yes/no', async () => {
    apiFetch.mockResolvedValue({ data: page(1, null) });
    await fetchHomeFeed({ personal: true, cursor: 'c2' });
    expect(Object.keys(apiFetch.mock.calls[0]![1].params).sort()).toEqual(['cursor', 'limit', 'personal']);
  });
});

describe('the chain of pages', () => {
  it('asks for each page with the cursor the page before it returned', async () => {
    startHomeFeed(false, page(1, 'c2'));
    apiFetch.mockResolvedValueOnce({ data: page(4, 'c3') }).mockResolvedValueOnce({ data: page(7, null) });
    expect((await fetchHomeFeedPage(2)).items.map((i) => i.id)).toEqual(['p4', 'p5', 'p6']);
    expect(apiFetch.mock.calls[0]![1].params.cursor).toBe('c2');
    expect((await fetchHomeFeedPage(3)).total).toBe(9);
    expect(apiFetch.mock.calls[1]![1].params.cursor).toBe('c3');
  });

  it('ends without a request when the page before was the last', async () => {
    startHomeFeed(false, page(1, 'c2'));
    apiFetch.mockResolvedValueOnce({ data: page(4, null) });
    await fetchHomeFeedPage(2);
    expect(await fetchHomeFeedPage(3)).toEqual({ items: [], total: 0 });
    expect(apiFetch).toHaveBeenCalledTimes(1);
  });

  it('refuses a page it has no cursor for, rather than guessing one', async () => {
    startHomeFeed(false, page(1, 'c2'));
    await expect(fetchHomeFeedPage(5)).rejects.toThrow(/no cursor/);
    resetHomeFeed();
    window.sessionStorage.clear();
    await expect(fetchHomeFeedPage(2)).rejects.toThrow(/no cursor/);
    expect(apiFetch).not.toHaveBeenCalled();
  });

  it('keeps asking for the kind of feed it started as', async () => {
    startHomeFeed(true, page(1, 'c2'));
    apiFetch.mockResolvedValueOnce({ data: page(4, null) });
    await fetchHomeFeedPage(2);
    expect(apiFetch.mock.calls[0]![1].params.personal).toBe(1);
  });

  it('survives leaving the page: Back can go on from where the loaded pages ended', async () => {
    startHomeFeed(false, page(1, 'c2'));
    apiFetch.mockResolvedValueOnce({ data: page(4, 'c3') });
    await fetchHomeFeedPage(2);
    // The page was left and re-entered: module state is gone, the tab's storage is not.
    resetHomeFeed();
    apiFetch.mockResolvedValueOnce({ data: page(7, null) });
    await fetchHomeFeedPage(3);
    expect(apiFetch.mock.calls[1]![1].params.cursor).toBe('c3');
  });

  it('fails loudly on an empty response, so the list shows "Try again" instead of an early end', async () => {
    startHomeFeed(false, page(1, 'c2'));
    apiFetch.mockResolvedValueOnce({ data: null });
    await expect(fetchHomeFeedPage(2)).rejects.toThrow(/empty/);
  });
});

describe('the first page, kept for coming Back', () => {
  it('is returned for the same kind of feed for half an hour', () => {
    const first = page(1, 'c2');
    startHomeFeed(false, first);
    expect(storedFirstPage(false)).toEqual(first);
    expect(storedFirstPage(false, Date.now() + 29 * 60 * 1000)).toEqual(first);
    expect(storedFirstPage(false, Date.now() + 31 * 60 * 1000)).toBeNull();
  });

  it('is not used for the other kind of feed (consent changed in between)', () => {
    startHomeFeed(false, page(1, 'c2'));
    expect(storedFirstPage(true)).toBeNull();
  });

  it('is nothing when storage is empty or damaged', () => {
    expect(storedFirstPage(false)).toBeNull();
    window.sessionStorage.setItem('kj:home-feed:first', '{broken');
    expect(storedFirstPage(false)).toBeNull();
  });
});
