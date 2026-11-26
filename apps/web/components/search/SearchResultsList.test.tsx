// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SearchView } from '@repo/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const search = vi.fn();
const event = vi.fn(async () => null);
const trackFirstParty = vi.fn();
const rememberSearchClick = vi.fn();

// The real batch loader runs: this checks what the search API is actually asked.
vi.mock('@/lib/api', () => ({
  searchApi: { search: (...a: unknown[]) => search(...a), event: (...a: unknown[]) => event(...(a as [])) },
  catalogApi: {},
  discoveryApi: {},
}));
vi.mock('@/lib/analytics/first-party', () => ({ trackFirstParty: (...a: unknown[]) => trackFirstParty(...a) }));
vi.mock('@/lib/search/search-attribution', () => ({ rememberSearchClick: (...a: unknown[]) => rememberSearchClick(...a) }));
vi.mock('@/components/products/ProductGrid', () => ({
  ProductGrid: ({ products, columns, pendingCount }: { products: SearchView[]; columns?: string; pendingCount?: number }) => (
    <ul data-testid="grid" data-columns={columns} data-pending={pendingCount ?? 0}>
      {products.map((p) => (
        <li key={p.id} data-id={p.id}>
          <a href={`/products/${p.slug}`}>{p.id}</a>
        </li>
      ))}
    </ul>
  ),
}));
vi.mock('@/hooks/use-product-view', () => ({ useProductView: () => ({ view: 'grid' }) }));

import { RolloutFlagsProvider } from '@/components/flags/RolloutFlags';
import { SearchResultsList } from './SearchResultsList';

const SEARCH_ID = '22222222-2222-4222-8222-222222222222';
const uuid = (n: number) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
const mk = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ id: uuid(from + i), slug: `toy-${from + i}` }) as unknown as SearchView);
const ids = () => [...document.querySelectorAll('[data-id]')].map((el) => el.getAttribute('data-id'));

interface FakeObserver {
  cb: (entries: unknown[]) => void;
  options?: { rootMargin?: string };
}
let observers: FakeObserver[] = [];
let container: HTMLDivElement;
let root: Root;

const FILTERS = { sort: 'price_asc', maxPrice: 500, brand: undefined };
function render(flag: 'on' | 'off', over: Partial<React.ComponentProps<typeof SearchResultsList>> = {}) {
  act(() =>
    root.render(
      <RolloutFlagsProvider values={{ PLP_CONTINUOUS_SCROLL: flag, HOME_FEED_ENABLED: 'off' }}>
        <SearchResultsList
          products={mk(1, 4)}
          page={1}
          limit={4}
          total={10}
          query="tedy ber"
          shownQuery="teddy bear"
          filters={FILTERS}
          searchParams={{ q: 'tedy ber', sort: 'price_asc', maxPrice: '500' }}
          searchId={SEARCH_ID}
          pagination={<nav data-testid="pagination" />}
          {...over}
        />
      </RolloutFlagsProvider>,
    ),
  );
}
/** The observer watching the last result, not the one watching the end of the list (see ProductListingLoadMore). */
const loader = () =>
  observers.filter((o) => o.options?.rootMargin !== undefined && o.options.rootMargin !== '1000000px 0px 0px 0px').at(-1);
const reach = () => act(async () => loader()!.cb([{ isIntersecting: true }]));

beforeEach(() => {
  search.mockReset();
  event.mockClear();
  trackFirstParty.mockReset();
  rememberSearchClick.mockReset();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/search?q=tedy+ber&sort=price_asc&maxPrice=500');
  observers = [];
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    private self: FakeObserver;
    constructor(cb: (entries: unknown[]) => void, options?: { rootMargin?: string }) {
      this.self = { cb, options };
      observers.push(this.self);
    }
    observe() {}
    disconnect() {}
  };
  window.scrollTo = vi.fn() as never;
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('search results, continuous loading off', () => {
  it('is the page of results and the numbered pagination, and loads nothing', () => {
    render('off');
    expect(ids()).toHaveLength(4);
    expect(container.querySelector('[data-testid="pagination"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="grid"]')!.getAttribute('data-columns')).toBe('with-sidebar');
    // No "Load more", no skeletons, nothing watching for the end of the list.
    expect(container.querySelector('a[rel="next"]')).toBeNull();
    expect(container.querySelector('[data-testid="grid"]')!.getAttribute('data-pending')).toBe('0');
    expect(loader()).toBeUndefined();
    expect(search).not.toHaveBeenCalled();
  });

  it('reports a click once: position in the whole result list, the search id, never the words', async () => {
    render('off', { products: mk(25, 28), page: 7 });
    await act(async () => container.querySelectorAll<HTMLAnchorElement>('[data-id] a')[1]!.click());
    // Page 7 of 4 per page starts at result 25; the second card is result 26.
    expect(trackFirstParty).toHaveBeenCalledWith('list.click', {
      surface: 'search',
      listId: undefined,
      searchId: SEARCH_ID,
      productId: uuid(26),
      position: 26,
    });
    expect(JSON.stringify(trackFirstParty.mock.calls)).not.toMatch(/tedy|teddy/);
    // The search funnel's own event and purchase attribution use the corrected words, as before.
    expect(event).toHaveBeenCalledTimes(1);
    expect(event).toHaveBeenCalledWith({ type: 'click', query: 'teddy bear', productId: uuid(26), position: 26, surface: 'results' });
    expect(rememberSearchClick).toHaveBeenCalledWith(expect.objectContaining({ id: uuid(26) }), 'teddy bear');
  });
});

describe('search results, continuous loading on', () => {
  it('asks for the next page of the SAME search: what was typed, the same filters and sort', async () => {
    search.mockResolvedValueOnce({ data: { products: mk(5, 8), total: 10 } });
    render('on');
    expect(container.querySelector('[data-testid="pagination"]')).toBeNull();
    await reach();
    expect(search).toHaveBeenCalledTimes(1);
    expect(search).toHaveBeenCalledWith('tedy ber', { sort: 'price_asc', maxPrice: 500, brand: undefined, page: 2, limit: 4 });
    expect(ids()).toHaveLength(8);
  });

  it('keeps a real link to the next page of results, and stops at the last one', async () => {
    search
      .mockResolvedValueOnce({ data: { products: mk(5, 8), total: 10 } })
      .mockResolvedValueOnce({ data: { products: mk(9, 10), total: 10 } });
    render('on');
    expect(container.querySelector('a[rel="next"]')!.getAttribute('href')).toBe('/search?q=tedy+ber&sort=price_asc&maxPrice=500&page=2');
    await reach();
    await reach();
    expect(ids()).toHaveLength(10);
    expect(container.querySelector('a[rel="next"]')).toBeNull();
    expect(container.textContent).toContain('Aapne sab dekh liya');
  });

  it('counts a click on a product from a later batch with its true position', async () => {
    search.mockResolvedValueOnce({ data: { products: mk(5, 8), total: 10 } });
    render('on');
    await reach();
    await act(async () => container.querySelectorAll<HTMLAnchorElement>('[data-id] a')[6]!.click());
    expect(trackFirstParty).toHaveBeenCalledWith('list.click', expect.objectContaining({ surface: 'search', searchId: SEARCH_ID, position: 7 }));
    expect(event).toHaveBeenCalledWith(expect.objectContaining({ type: 'click', productId: uuid(7), position: 7 }));
  });

  it('survives an empty or failed batch without losing the results on the page', async () => {
    search.mockResolvedValueOnce({ data: null });
    render('on');
    await reach();
    expect(ids()).toHaveLength(4);
  });

  it('keeps the results on the page when the rollout switches on after first paint', () => {
    render('off');
    const before = [...container.querySelectorAll('[data-id]')];
    render('on');
    const after = [...container.querySelectorAll('[data-id]')];
    after.forEach((node, i) => expect(node).toBe(before[i]));
    expect(container.querySelector('[data-testid="pagination"]')).toBeNull();
  });
});
