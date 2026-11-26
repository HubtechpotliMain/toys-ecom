// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SearchView } from '@repo/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fetchListingBatch = vi.fn();
const trackFirstParty = vi.fn();

vi.mock('@/lib/plp-pagination', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plp-pagination')>('@/lib/plp-pagination');
  return { ...actual, fetchListingBatch: (...a: unknown[]) => fetchListingBatch(...a) };
});
vi.mock('@/lib/analytics/first-party', () => ({ trackFirstParty: (...a: unknown[]) => trackFirstParty(...a) }));
vi.mock('./ProductGrid', () => ({
  ProductGrid: ({ products, pendingCount }: { products: SearchView[]; pendingCount?: number }) => (
    <ul data-testid="grid" data-pending={pendingCount ?? 0}>
      {products.map((p) => (
        <li key={p.id} data-id={p.id}>
          <a href={`/products/${p.slug}`}>{p.id}</a>
        </li>
      ))}
      {Array.from({ length: pendingCount ?? 0 }, (_, i) => (
        <li key={`pending-${products.length + i}`} data-placeholder />
      ))}
    </ul>
  ),
}));
vi.mock('./card/ProductCardSkeleton', () => ({
  ProductCardSkeleton: () => <div data-testid="skeleton" />,
  ProductGridSkeleton: () => <div data-testid="skeleton" />,
}));
vi.mock('@/hooks/use-product-view', () => ({ useProductView: () => ({ view: 'grid' }) }));

import { RolloutFlagsProvider } from '@/components/flags/RolloutFlags';
import { AUTO_RETRIES } from '@/hooks/use-load-more-products';
import { ProductListingLoadMore } from './ProductListingLoadMore';

const uuid = (n: number) => `${String(n).padStart(8, '0')}-1111-4111-8111-111111111111`;
const mk = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ id: uuid(from + i), slug: `toy-${from + i}` }) as unknown as SearchView);
const ids = () => [...document.querySelectorAll('[data-id]')].map((el) => el.getAttribute('data-id'));
const nextLink = () => document.querySelector<HTMLAnchorElement>('a[rel="next"]');

interface FakeObserver {
  cb: (entries: unknown[]) => void;
  targets: Element[];
  options?: { rootMargin?: string };
}
let observers: FakeObserver[] = [];
let container: HTMLDivElement;
let root: Root;

function mount(over: Partial<React.ComponentProps<typeof ProductListingLoadMore>> = {}, flag: 'on' | 'off' = 'on') {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <RolloutFlagsProvider values={{ PLP_CONTINUOUS_SCROLL: flag, HOME_FEED_ENABLED: 'off' }}>
        <ProductListingLoadMore
          initialProducts={mk(1, 4)}
          page={1}
          limit={4}
          total={40}
          source={{ kind: 'category', slug: 'cars' }}
          filters={{ sort: 'price_asc' }}
          pathname="/categories/cars"
          searchParams={{ sort: 'price_asc' }}
          {...over}
        />
      </RolloutFlagsProvider>,
    );
  });
}
function unmount() {
  act(() => root.unmount());
  container.remove();
}

/** The observer that triggers loading: the one watching the last product (continuous mode). */
const PAST_THE_END = '1000000px 0px 0px 0px';
const loader = () => observers.filter((o) => o.options?.rootMargin !== undefined && o.options.rootMargin !== PAST_THE_END).at(-1)!;
/** The observer that watches the first card of each batch (the one created with thresholds). */
const tracker = () => observers.filter((o) => o.options !== undefined && o.options.rootMargin === undefined).at(-1)!;
/** The observer that watches the end of the list (created with no options). */
const endWatcher = () => observers.filter((o) => o.options?.rootMargin === PAST_THE_END).at(-1)!;
const reach = () => act(async () => loader().cb([{ isIntersecting: true }]));
const flush = () => act(async () => undefined);

beforeEach(() => {
  fetchListingBatch.mockReset();
  trackFirstParty.mockReset();
  window.sessionStorage.clear();
  window.history.replaceState(null, '', '/categories/cars?sort=price_asc');
  observers = [];
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    private self: FakeObserver;
    constructor(cb: (entries: unknown[]) => void, options?: { rootMargin?: string }) {
      this.self = { cb, targets: [], options };
      observers.push(this.self);
    }
    observe(el: Element) {
      this.self.targets.push(el);
    }
    disconnect() {
      this.self.targets = [];
    }
  };
  window.scrollTo = vi.fn() as never;
});

afterEach(() => {
  unmount();
  vi.useRealTimers();
});
describe('a page with no ?page=N of its own (brand, age, interest)', () => {
  const brand = {
    source: { kind: 'products' as const },
    filters: { brand: 'ekta' },
    pathname: '/brands/ekta',
    searchParams: {},
    paged: false,
    listId: 'brand_ekta',
    limit: 4,
    total: 10,
  };

  beforeEach(() => window.history.replaceState(null, '', '/brands/ekta'));

  it('is exactly the fixed first batch while the flag is off', () => {
    mount(brand, 'off');
    expect(ids()).toHaveLength(4);
    // Nothing watches for the end of the list (the one observer left only counts what was seen).
    expect(observers.filter((o) => o.options?.rootMargin !== undefined)).toHaveLength(0);
    expect(container.querySelector('[data-testid="grid"]')!.getAttribute('data-pending')).toBe('0');
    expect(container.querySelector('button')).toBeNull();
    expect(container.querySelector('a[rel="next"]')).toBeNull();
    expect(container.querySelector('[role="status"]')).toBeNull();
    expect(fetchListingBatch).not.toHaveBeenCalled();
  });

  it('loads the rest on scroll, asking for the same brand, and never links to or writes a page number', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 10 }).mockResolvedValueOnce({ items: mk(9, 10), total: 10 });
    mount(brand);
    expect(container.querySelector('a[rel="next"]')).toBeNull();
    expect(container.querySelector('a[rel="prev"]')).toBeNull();
    await reach();
    expect(fetchListingBatch).toHaveBeenLastCalledWith({ kind: 'products' }, { brand: 'ekta' }, 2, 4);
    await act(async () => tracker().cb([{ isIntersecting: true, intersectionRatio: 1, target: tracker().targets.at(-1) }]));
    expect(window.location.search).toBe('');
    await reach();
    expect(ids()).toHaveLength(10);
    expect(container.textContent).toContain('Aapne sab dekh liya');
  });

  it('offers a button, not a link, when a batch keeps failing', async () => {
    vi.useFakeTimers();
    try {
      fetchListingBatch.mockRejectedValue(new Error('offline'));
      mount(brand);
      await reach();
      for (let i = 0; i < AUTO_RETRIES; i++) await act(async () => void (await vi.advanceTimersByTimeAsync(10_000)));
      const retry = container.querySelector('button')!;
      expect(retry.textContent).toBe('Try again');
      expect(retry.className).toMatch(/button/);
      expect(container.querySelector('a[rel="next"]')).toBeNull();
      fetchListingBatch.mockReset();
      fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 10 });
      await act(async () => retry.click());
      expect(ids()).toHaveLength(8);
    } finally {
      vi.useRealTimers();
    }
  });

  it('keeps the cards on the page when a percentage rollout switches on after first paint', async () => {
    const render = (flag: 'on' | 'off') =>
      act(() =>
        root.render(
          <RolloutFlagsProvider values={{ PLP_CONTINUOUS_SCROLL: flag, HOME_FEED_ENABLED: 'off' }}>
            <ProductListingLoadMore initialProducts={mk(1, 4)} page={1} {...brand} />
          </RolloutFlagsProvider>,
        ),
      );
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    render('off');
    const before = [...container.querySelectorAll('[data-id]')];
    render('on');
    const after = [...container.querySelectorAll('[data-id]')];
    // The same DOM nodes: nothing was unmounted, so no image reloads and nothing jumps.
    expect(after).toHaveLength(4);
    after.forEach((node, i) => expect(node).toBe(before[i]));
    expect(container.querySelector('a[href="#after-products"]')).not.toBeNull();
  });

  it('names the list in analytics by what it is', async () => {
    mount(brand);
    await act(async () => container.querySelector<HTMLAnchorElement>('[data-id] a')!.click());
    expect(trackFirstParty).toHaveBeenCalledWith('list.click', expect.objectContaining({ listId: 'brand_ekta', position: 1 }));
  });
});
