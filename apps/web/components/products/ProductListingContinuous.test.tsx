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
const loader = () => observers.filter((o) => o.options?.rootMargin !== undefined).at(-1)!;
/** The observer that watches the first card of each batch (the one created with thresholds). */
const tracker = () => observers.filter((o) => o.options !== undefined && o.options.rootMargin === undefined).at(-1)!;
/** The observer that watches the end of the list (created with no options). */
const endWatcher = () => observers.filter((o) => o.options === undefined).at(-1)!;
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

describe('continuous loading', () => {
  it('keeps loading as the shopper scrolls, with no cap and no button to tap', async () => {
    for (let p = 2; p <= 7; p++) fetchListingBatch.mockResolvedValueOnce({ items: mk(p * 4 - 3, p * 4), total: 40 });
    mount();
    for (let i = 0; i < 6; i++) await reach();
    expect(fetchListingBatch).toHaveBeenCalledTimes(6);
    expect(ids()).toHaveLength(28);
    expect(container.textContent).toContain('Showing 1–28 of 40 products');
    // The crawlable link is still in the page, just not presented as a button.
    expect(nextLink()!.getAttribute('href')).toBe('/categories/cars?sort=price_asc&page=8');
    expect(nextLink()!.className).toMatch(/quietNext/);
  });

  it('watches the last product from a screen and a half away, and while the shopper is on the placeholders after it', async () => {
    const rect = (bottom: number) => ({ top: bottom - 298, bottom, left: 0, right: 0, width: 0, height: 298, x: 0, y: bottom - 298, toJSON: () => ({}) }) as DOMRect;
    // The last product ends 1,000px down; the placeholders after it end 3,600px further.
    const original = Element.prototype.getBoundingClientRect;
    Element.prototype.getBoundingClientRect = function (this: Element) {
      if (this.hasAttribute('data-placeholder')) return rect(4600);
      if (this.hasAttribute('data-id')) return rect(1000);
      return original.call(this);
    };
    try {
      fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
      mount();
      await reach();
      // Bottom: 150% of the screen early. Top: exactly the placeholders. A
      // fling that leaves the last product above the screen still loads (the
      // list used to stay stuck there), but a shopper past the placeholders,
      // at the footer, is left alone (it used to load 334 products under them).
      expect(loader().options!.rootMargin).toBe('3600px 0px 150% 0px');
      expect(loader().targets[0]!.getAttribute('data-id')).toBe(uuid(8));
    } finally {
      Element.prototype.getBoundingClientRect = original;
    }
  });

  it('does not push the footer down when a batch lands while the shopper is at the end of the list', async () => {
    let land!: (v: unknown) => void;
    fetchListingBatch.mockReturnValueOnce(new Promise((r) => (land = r)));
    mount();
    const grid = () => container.querySelector('[data-testid="grid"]')!;
    expect(grid().querySelectorAll('[data-placeholder]')).toHaveLength(4);
    await reach();
    // While it loads, the shopper reaches the end of the list (the count line and the footer).
    await act(async () => endWatcher().cb([{ isIntersecting: true }]));
    await act(async () => land({ items: mk(5, 8), total: 40 }));
    // Four placeholders became four products; none were added after them.
    expect(ids()).toHaveLength(8);
    expect(grid().querySelectorAll('[data-placeholder]')).toHaveLength(0);
    // Nothing will load by itself here, so the way on is a visible button.
    expect(nextLink()!.className).toMatch(/button/);
    expect(nextLink()!.textContent).toBe('Load more products');
    // Scrolling back up into the list brings the placeholders (and automatic loading) back.
    await act(async () => endWatcher().cb([{ isIntersecting: false }]));
    expect(grid().querySelectorAll('[data-placeholder]')).toHaveLength(4);
    expect(nextLink()!.className).toMatch(/quietNext/);
  });

  it('keeps its placeholders when a batch lands with the end of the list out of sight', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    mount();
    await reach();
    expect(container.querySelectorAll('[data-placeholder]')).toHaveLength(4);
  });

  it('returns to the product that was tapped, where it was on the screen', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    mount();
    await reach();
    // The sixth product is tapped while it sits 300px from the top of the screen.
    const rect = (top: number) => ({ top, bottom: top + 298, left: 0, right: 0, width: 0, height: 298, x: 0, y: top, toJSON: () => ({}) });
    const tapped = container.querySelectorAll<HTMLElement>('[data-id]')[5]!;
    tapped.getBoundingClientRect = () => rect(300) as DOMRect;
    await act(async () => tapped.querySelector('a')!.click());
    unmount();
    window.dispatchEvent(new PopStateEvent('popstate'));

    // On return the rows above have only an estimated height, so that product is now 2,779px down the page.
    const raf = vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0);
    mount();
    container.querySelectorAll<HTMLElement>('[data-id]')[5]!.getBoundingClientRect = () => rect(2779) as DOMRect;
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true });
    await act(async () => raf.mock.calls.forEach(([cb]) => cb(0)));
    // Scrolled so that it is 300px from the top again: 2779 - 300.
    expect(window.scrollTo).toHaveBeenCalledWith(0, 2479);
    raf.mockRestore();
  });

  it('holds the place of the next batch inside the grid, and of the last partial batch exactly', async () => {
    mount({ total: 10 });
    expect(container.querySelector('[data-testid="grid"]')!.getAttribute('data-pending')).toBe('4');
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 10 });
    await reach();
    // Two products are left: two placeholders, not four.
    expect(container.querySelector('[data-testid="grid"]')!.getAttribute('data-pending')).toBe('2');
    fetchListingBatch.mockResolvedValueOnce({ items: mk(9, 10), total: 10 });
    await reach();
    expect(container.querySelector('[data-testid="grid"]')!.getAttribute('data-pending')).toBe('0');
    expect(container.textContent).toContain('Aapne sab dekh liya!');
    expect(nextLink()).toBeNull();
  });

  it('tells a screen reader what arrived, and offers a way past the list', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    mount();
    expect(container.querySelector('a[href="#after-products"]')!.textContent).toBe('Skip product list');
    expect(container.querySelector('#after-products')).not.toBeNull();
    await reach();
    const live = [...container.querySelectorAll('[role="status"]')].map((el) => el.textContent);
    expect(live).toContain('4 more toys loaded.');
  });

  it('retries a failed batch by itself, 1 s, 2 s and 4 s apart, then leaves it to the shopper', async () => {
    vi.useFakeTimers();
    fetchListingBatch.mockRejectedValue(new Error('offline'));
    mount();
    await reach();
    expect(fetchListingBatch).toHaveBeenCalledTimes(1);
    expect(container.querySelector('[role="alert"]')!.textContent).toContain('Check your connection');

    // Scrolling while a retry is pending must not add requests.
    await reach();
    await reach();
    expect(fetchListingBatch).toHaveBeenCalledTimes(1);

    for (const [wait, calls] of [[1000, 2], [2000, 3], [4000, 4]] as const) {
      await act(async () => {
        vi.advanceTimersByTime(wait);
      });
      await flush();
      expect(fetchListingBatch).toHaveBeenCalledTimes(calls);
    }
    expect(calls()).toBe(AUTO_RETRIES + 1);
    // No fourth automatic retry.
    await act(async () => {
      vi.advanceTimersByTime(60_000);
    });
    expect(fetchListingBatch).toHaveBeenCalledTimes(AUTO_RETRIES + 1);
    // The shopper can still try: the link is shown again as a button.
    expect(nextLink()!.textContent).toBe('Try again');
    expect(nextLink()!.className).toMatch(/button/);
    expect(ids()).toHaveLength(4);

    fetchListingBatch.mockReset();
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    await act(async () => {
      nextLink()!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
    });
    expect(ids()).toHaveLength(8);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('keeps the address bar on the batch being looked at, without adding history entries', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 }).mockResolvedValueOnce({ items: mk(9, 12), total: 40 });
    mount();
    await reach();
    await reach();
    const before = window.history.length;
    const firstOfPage3 = tracker().targets.find((el) => el.getAttribute('data-id') === uuid(9))!;
    act(() => tracker().cb([{ target: firstOfPage3, isIntersecting: true, intersectionRatio: 0.2, boundingClientRect: { top: 500 }, rootBounds: { bottom: 800 } }]));
    expect(window.location.search).toBe('?sort=price_asc&page=3');
    // Scrolling back up: the card leaves through the bottom of the screen.
    act(() => tracker().cb([{ target: firstOfPage3, isIntersecting: false, intersectionRatio: 0, boundingClientRect: { top: 900 }, rootBounds: { bottom: 800 } }]));
    expect(window.location.search).toBe('?sort=price_asc&page=2');
    // Back at the first batch the URL is the canonical one again.
    const firstOfPage1 = tracker().targets.find((el) => el.getAttribute('data-id') === uuid(1))!;
    act(() => tracker().cb([{ target: firstOfPage1, isIntersecting: true, intersectionRatio: 1, boundingClientRect: { top: 100 }, rootBounds: { bottom: 800 } }]));
    expect(window.location.search).toBe('?sort=price_asc');
    expect(window.history.length).toBe(before);
  });

  it('reports a batch as seen after a second on screen, once, with ids and positions only', async () => {
    vi.useFakeTimers();
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    mount();
    await reach();
    const firstOfPage2 = tracker().targets.find((el) => el.getAttribute('data-id') === uuid(5))!;
    const seen = { target: firstOfPage2, isIntersecting: true, intersectionRatio: 0.8, boundingClientRect: { top: 300 }, rootBounds: { bottom: 800 } };
    act(() => tracker().cb([seen]));
    expect(trackFirstParty).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(trackFirstParty).toHaveBeenCalledWith('list.impression', {
      surface: 'plp',
      listId: 'cars',
      page: 2,
      position: 5,
      count: 4,
      total: 40,
      productIds: [uuid(5), uuid(6), uuid(7), uuid(8)],
    });
    act(() => tracker().cb([seen]));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(trackFirstParty.mock.calls.filter(([name]) => name === 'list.impression')).toHaveLength(1);
  });

  it('does not count a batch that was only glimpsed', async () => {
    vi.useFakeTimers();
    mount();
    const first = tracker().targets[0]!;
    act(() => tracker().cb([{ target: first, isIntersecting: true, intersectionRatio: 0.9, boundingClientRect: { top: 100 }, rootBounds: { bottom: 800 } }]));
    act(() => {
      vi.advanceTimersByTime(400);
    });
    act(() => tracker().cb([{ target: first, isIntersecting: false, intersectionRatio: 0, boundingClientRect: { top: -900 }, rootBounds: { bottom: 800 } }]));
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    expect(trackFirstParty).not.toHaveBeenCalled();
  });

  it('reports a click with the position in the whole listing', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    mount();
    await reach();
    act(() => {
      container.querySelector<HTMLAnchorElement>('a[href="/products/toy-6"]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    expect(trackFirstParty).toHaveBeenCalledWith('list.click', { surface: 'plp', listId: 'cars', productId: uuid(6), position: 6 });
  });

  it('brings the whole list back on Back, even when the URL now says page 3', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 }).mockResolvedValueOnce({ items: mk(9, 12), total: 40 });
    mount();
    await reach();
    await reach();
    unmount();
    window.dispatchEvent(new PopStateEvent('popstate'));
    // The address bar was left on page 3, so that is what the server renders on return.
    mount({ initialProducts: mk(9, 12), page: 3, searchParams: { sort: 'price_asc', page: '3' } });
    expect(ids()).toHaveLength(12);
    expect(ids()[0]).toBe(uuid(1));
    expect(container.textContent).toContain('Showing 1–12 of 40 products');
    // Nothing above the list was lost, so there is no "previous products" link.
    expect(container.querySelector('a[rel="prev"]')).toBeNull();
    expect(nextLink()!.getAttribute('href')).toBe('/categories/cars?sort=price_asc&page=4');
    expect(trackFirstParty).toHaveBeenCalledWith('nav.back_restore', { surface: 'plp', count: 12 });
  });

  it('does not restore another list’s snapshot', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    mount();
    await reach();
    unmount();
    window.dispatchEvent(new PopStateEvent('popstate'));
    // Same path and filters, but the catalogue no longer has these products first.
    mount({ initialProducts: mk(101, 104) });
    expect(ids()).toEqual([uuid(101), uuid(102), uuid(103), uuid(104)]);
  });

  it('does not mistake a Back somewhere else for a return to this list', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    mount();
    await reach();
    unmount();
    // On a product page the search overlay closes with history.back(); then a category link is clicked.
    window.history.replaceState(null, '', '/products/toy-1');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.history.replaceState(null, '', '/categories/cars?sort=price_asc');
    mount();
    expect(ids()).toHaveLength(4);
    expect(window.scrollTo).not.toHaveBeenCalled();
    expect(trackFirstParty).not.toHaveBeenCalledWith('nav.back_restore', expect.anything());
  });

  it('after a restore, leaves the address bar alone until the shopper really scrolls', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 }).mockResolvedValueOnce({ items: mk(9, 12), total: 40 });
    mount();
    await reach();
    await reach();
    unmount();
    // They were reading the second batch when they left.
    window.history.replaceState(null, '', '/categories/cars?sort=price_asc&page=2');
    window.dispatchEvent(new PopStateEvent('popstate'));
    mount({ initialProducts: mk(5, 8), page: 2, searchParams: { sort: 'price_asc', page: '2' } });
    expect(ids()).toHaveLength(12);
    const [, second, third] = tracker().targets;
    const below = { isIntersecting: false, intersectionRatio: 0, boundingClientRect: { top: 5000 }, rootBounds: { bottom: 800 } };
    // The observer's first report: the third batch is further down, not "scrolled away from".
    await act(async () => tracker().cb([{ ...below, target: third }]));
    expect(window.location.search).toBe('?sort=price_asc&page=2');
    // Now it comes on screen and then leaves through the bottom: that IS scrolling back up.
    await act(async () => tracker().cb([{ isIntersecting: true, intersectionRatio: 1, target: third }]));
    expect(window.location.search).toBe('?sort=price_asc&page=3');
    await act(async () => tracker().cb([{ ...below, target: third }]));
    expect(window.location.search).toBe('?sort=price_asc&page=2');
    expect(second).toBeDefined();
  });

  it('counts a middle-click as opening the product, and a right-click as nothing', async () => {
    mount();
    const link = container.querySelector<HTMLAnchorElement>('[data-id] a')!;
    await act(async () => void link.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 })));
    expect(trackFirstParty).not.toHaveBeenCalledWith('list.click', expect.anything());
    await act(async () => void link.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 1 })));
    expect(trackFirstParty).toHaveBeenCalledWith('list.click', expect.objectContaining({ position: 1 }));
  });

  it('never says it is showing more products than there are', async () => {
    // The count was two short by the time the second page was asked for.
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 6 });
    mount({ total: 6 });
    await reach();
    expect(container.textContent).toContain('Showing 1–8 of 8 products');
  });

  it('announces a batch once, not twice', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 });
    mount();
    await reach();
    expect(container.querySelectorAll('[role="status"]')).toHaveLength(1);
    expect(container.querySelector('[role="status"]')!.textContent).toBe('4 more toys loaded.');
  });

  it('with the flag off, behaves exactly as before', async () => {
    fetchListingBatch.mockResolvedValue({ items: [], total: 40 });
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 40 }).mockResolvedValueOnce({ items: mk(9, 12), total: 40 });
    mount({}, 'off');
    expect(container.querySelector('[data-testid="grid"]')!.getAttribute('data-pending')).toBe('0');
    expect(container.querySelector('a[href="#after-products"]')).toBeNull();
    expect(loader().options!.rootMargin).toBe('0px 0px 600px 0px');
    for (let i = 0; i < 4; i++) await reach();
    expect(fetchListingBatch).toHaveBeenCalledTimes(2);
    expect(nextLink()!.className).toMatch(/button/);
    expect(window.location.search).toBe('?sort=price_asc');
  });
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

function calls() {
  return fetchListingBatch.mock.calls.length;
}
