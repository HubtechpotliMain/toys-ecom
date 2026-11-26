// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView = () => {};

const routerPush = vi.fn();
const routerPrefetch = vi.fn();
const router = { push: routerPush, replace: vi.fn(), prefetch: routerPrefetch };
vi.mock('next/navigation', () => ({ useRouter: () => router }));

type Pending = { q: string; signal?: AbortSignal; resolve: (v: unknown) => void };
const pending: Pending[] = [];
const event = vi.fn().mockResolvedValue(null);
vi.mock('@/lib/api', () => ({
  searchApi: {
    autocomplete: vi.fn(
      (q: string, signal?: AbortSignal) => new Promise((resolve) => pending.push({ q, signal, resolve })),
    ),
    trending: vi.fn().mockResolvedValue({ data: { trending: ['rc car'] } }),
    event: (...args: unknown[]) => event(...args),
  },
}));

import { useSearchSuggestions } from './use-search-suggestions';

function answer(q: string, products: Array<{ id: string; slug: string; name: string }>) {
  return {
    data: {
      query: q,
      correctedQuery: null,
      didYouMean: null,
      queries: [],
      categories: [{ name: 'Puzzles', href: '/categories/toys/puzzles', count: 4, kind: 'subcategory' }],
      brands: [],
      products: products.map((p) => ({ ...p, pricing: { sellingPrice: 100, mrp: 120 }, thumbnailUrl: null, flags: {} })),
      total: products.length,
      engine: 'meilisearch',
      degraded: false,
    },
  };
}

let hook: ReturnType<typeof useSearchSuggestions>;
function Harness() {
  hook = useSearchSuggestions({ active: false });
  return null;
}

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  vi.useFakeTimers();
  pending.length = 0;
  routerPush.mockClear();
  event.mockClear();
  window.localStorage.clear();
  window.sessionStorage.clear();
  container = document.createElement('div');
  root = createRoot(container);
  act(() => root.render(<Harness />));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

const key = (k: string, extra: Partial<KeyboardEvent> = {}) =>
  ({ key: k, shiftKey: extra.shiftKey ?? false, preventDefault: vi.fn(), nativeEvent: { isComposing: false, ...extra }, keyCode: 0 }) as unknown as React.KeyboardEvent<HTMLInputElement>;

async function type(q: string) {
  act(() => hook.handleQueryChange(q));
  await act(async () => {
    vi.advanceTimersByTime(200);
  });
}

describe('useSearchSuggestions', () => {
  it('debounces keystrokes into one request', async () => {
    act(() => hook.handleQueryChange('pu'));
    act(() => hook.handleQueryChange('puz'));
    act(() => hook.handleQueryChange('puzz'));
    await act(async () => {
      vi.advanceTimersByTime(200);
    });
    expect(pending.map((p) => p.q)).toEqual(['puzz']);
  });

  it('does not query for a single character', async () => {
    await type('p');
    expect(pending).toHaveLength(0);
    expect(hook.hasQuery).toBe(false);
  });

  it('aborts the superseded request and ignores its late answer', async () => {
    await type('lego');
    await type('lego set');
    expect(pending[0]!.signal?.aborted).toBe(true);
    await act(async () => pending[1]!.resolve(answer('lego set', [{ id: 'b', slug: 'b', name: 'Blocks Set' }])));
    await act(async () => pending[0]!.resolve(answer('lego', [{ id: 'a', slug: 'a', name: 'Old' }])));
    expect(hook.results?.query).toBe('lego set');
  });

  it('Enter with nothing highlighted searches for exactly what was typed', async () => {
    await type('puzle');
    await act(async () => pending[0]!.resolve(answer('puzle', [{ id: 'p', slug: 'puzzle-board', name: 'Puzzle Board' }])));
    act(() => hook.makeKeyDownHandler(() => {})(key('Enter')));
    expect(routerPush).toHaveBeenCalledWith('/search?q=puzle');
  });

  it('ArrowDown then Enter opens the highlighted suggestion and reports it', async () => {
    await type('puz');
    await act(async () => pending[0]!.resolve(answer('puz', [{ id: 'p1', slug: 'puzzle-board', name: 'Puzzle Board' }])));
    const items = hook.flatItems;
    const productIndex = items.findIndex((i) => i.type === 'product');
    const handler = () => hook.makeKeyDownHandler(() => {});
    routerPrefetch.mockClear();
    for (let i = 0; i < productIndex; i++) act(() => handler()(key('ArrowDown')));
    // Arrowing through searches fetches nothing ahead.
    expect(routerPrefetch).not.toHaveBeenCalled();
    act(() => handler()(key('ArrowDown')));
    // The highlighted product page is fetched ahead, once.
    expect(routerPrefetch).toHaveBeenCalledTimes(1);
    expect(routerPrefetch).toHaveBeenCalledWith('/products/puzzle-board');
    act(() => handler()(key('Enter')));
    expect(routerPush).toHaveBeenCalledWith('/products/puzzle-board');
    expect(event).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'suggestion_selected', suggestionType: 'product', productId: 'p1', surface: 'autocomplete' }),
    );
  });

  it('ignores Enter while an IME is composing', async () => {
    await type('खिलौना');
    act(() => hook.makeKeyDownHandler(() => {})(key('Enter', { isComposing: true })));
    expect(routerPush).not.toHaveBeenCalled();
  });

  it('Delete forgets the highlighted recent search (the × beside it cannot be reached by keyboard)', async () => {
    window.localStorage.clear();
    const { saveRecentSearch, loadRecentSearches } = await import('@/lib/search/search-history');
    saveRecentSearch('teddy bear');
    saveRecentSearch('rc car');
    act(() => hook.refreshRecents());
    expect(hook.flatItems.slice(0, 2).map((i) => i.type)).toEqual(['history', 'history']);
    const first = hook.flatItems[0]!.label;
    act(() => hook.makeKeyDownHandler(() => {})(key('ArrowDown')));
    act(() => hook.makeKeyDownHandler(() => {})(key('Delete')));
    expect(loadRecentSearches()).not.toContain(first);
    expect(hook.recentSearches).toHaveLength(1);
    // Delete with nothing highlighted, or on something that is not a recent search, does nothing.
    act(() => hook.makeKeyDownHandler(() => {})(key('Escape')));
    act(() => hook.makeKeyDownHandler(() => {})(key('Delete')));
    expect(hook.recentSearches).toHaveLength(1);
  });

  it('Shift+Delete on a highlighted recent search clears them all ("Clear all" cannot be reached by keyboard)', async () => {
    window.localStorage.clear();
    const { saveRecentSearch, loadRecentSearches } = await import('@/lib/search/search-history');
    saveRecentSearch('teddy bear');
    saveRecentSearch('rc car');
    act(() => hook.refreshRecents());
    // With nothing highlighted it does nothing: a stray key press must not wipe the list.
    act(() => hook.makeKeyDownHandler(() => {})(key('Delete', { shiftKey: true })));
    expect(hook.recentSearches).toHaveLength(2);
    act(() => hook.makeKeyDownHandler(() => {})(key('ArrowDown')));
    act(() => hook.makeKeyDownHandler(() => {})(key('Delete', { shiftKey: true })));
    expect(loadRecentSearches()).toEqual([]);
    expect(hook.recentSearches).toEqual([]);
    expect(hook.activeId).toBeNull();
  });

  it('Escape first clears the highlight, then dismisses', async () => {
    await type('puz');
    await act(async () => pending[0]!.resolve(answer('puz', [{ id: 'p1', slug: 's', name: 'Puzzle' }])));
    const onDismiss = vi.fn();
    act(() => hook.makeKeyDownHandler(onDismiss)(key('ArrowDown')));
    act(() => hook.makeKeyDownHandler(onDismiss)(key('Escape')));
    expect(onDismiss).not.toHaveBeenCalled();
    expect(hook.activeId).toBeNull();
    act(() => hook.makeKeyDownHandler(onDismiss)(key('Escape')));
    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('answers a repeated prefix from memory (backspacing costs no request)', async () => {
    await type('drone');
    await act(async () => pending[0]!.resolve(answer('drone', [{ id: 'd', slug: 'd', name: 'Drone' }])));
    await type('dron');
    await act(async () => pending[1]!.resolve(answer('dron', [{ id: 'd', slug: 'd', name: 'Drone' }])));
    await type('drone');
    expect(pending).toHaveLength(2);
    expect(hook.results?.query).toBe('drone');
  });

  it('distinguishes a failed request from no matches', async () => {
    const { searchApi } = await import('@/lib/api');
    (searchApi.autocomplete as ReturnType<typeof vi.fn>).mockImplementationOnce(() => Promise.reject(new Error('503')));
    await type('robot');
    await act(async () => {});
    expect(hook.failed).toBe(true);
    expect(hook.showNoResults).toBe(true);
  });
});
