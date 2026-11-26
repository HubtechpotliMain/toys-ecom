// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SearchView } from '@repo/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fetchListingBatch = vi.fn();

vi.mock('@/lib/plp-pagination', async () => {
  const actual = await vi.importActual<typeof import('@/lib/plp-pagination')>('@/lib/plp-pagination');
  return { ...actual, fetchListingBatch: (...a: unknown[]) => fetchListingBatch(...a) };
});
vi.mock('./ProductGrid', () => ({
  ProductGrid: ({ products, pendingCount = 0 }: { products: SearchView[]; pendingCount?: number }) => (
    <ul data-testid="grid">
      {products.map((p) => (
        <li key={p.id} data-id={p.id} />
      ))}
      {Array.from({ length: pendingCount }, (_, i) => (
        <li key={`pending-${i}`} data-testid="skeleton" />
      ))}
    </ul>
  ),
}));
vi.mock('@/hooks/use-product-view', () => ({ useProductView: () => ({ view: 'grid' }) }));

import { ProductListingLoadMore } from './ProductListingLoadMore';

const mk = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, i) => ({ id: `p${from + i}` }) as unknown as SearchView);
const ids = () => [...document.querySelectorAll('[data-id]')].map((el) => el.getAttribute('data-id'));
const link = () => document.querySelector<HTMLAnchorElement>('a[rel="next"]');

let container: HTMLDivElement;
let root: Root;
let observerCallbacks: Array<(e: Array<{ isIntersecting: boolean }>) => void> = [];

function mount(over: Partial<React.ComponentProps<typeof ProductListingLoadMore>> = {}) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root.render(
      <ProductListingLoadMore
        initialProducts={mk(1, 4)}
        page={1}
        limit={4}
        total={10}
        source={{ kind: 'category', slug: 'cars' }}
        filters={{ sort: 'price_asc', brand: 'hot-wheels' }}
        pathname="/categories/cars"
        searchParams={{ sort: 'price_asc', brand: 'hot-wheels' }}
        {...over}
      />,
    );
  });
}

const click = () =>
  act(async () => {
    link()!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 }));
  });

beforeEach(() => {
  fetchListingBatch.mockReset();
  window.sessionStorage.clear();
  observerCallbacks = [];
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    constructor(cb: (e: Array<{ isIntersecting: boolean }>) => void) {
      observerCallbacks.push(cb);
    }
    observe() {}
    disconnect() {}
  };
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('ProductListingLoadMore', () => {
  it('renders the server batch and a crawlable next link that keeps the filters', () => {
    mount();
    expect(ids()).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(link()!.getAttribute('href')).toBe('/categories/cars?sort=price_asc&brand=hot-wheels&page=2');
    expect(container.textContent).toContain('Showing 1–4 of 10 products');
  });

  it('appends the next batch with the same filters and no duplicates', async () => {
    // p4 overlaps the previous batch (catalogue shifted between requests).
    fetchListingBatch.mockResolvedValueOnce({ items: mk(4, 7), total: 10 });
    mount();
    await click();
    expect(fetchListingBatch).toHaveBeenCalledWith(
      { kind: 'category', slug: 'cars' },
      { sort: 'price_asc', brand: 'hot-wheels' },
      2,
      4,
    );
    expect(ids()).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7']);
    expect(link()!.getAttribute('href')).toContain('page=3');
  });

  it('sends one request for rapid double clicks', async () => {
    let resolve!: (v: unknown) => void;
    fetchListingBatch.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    mount();
    // Idle: nothing is held back for a batch nobody asked for yet.
    expect(container.querySelector('[data-testid="skeleton"]')).toBeNull();
    await click();
    // Loading: the whole next batch holds its place INSIDE the grid, so the
    // products land where the placeholders were and the footer does not jump.
    const grid = container.querySelector('[data-testid="grid"]')!;
    expect(grid.querySelectorAll('[data-testid="skeleton"]')).toHaveLength(4);
    await click();
    expect(fetchListingBatch).toHaveBeenCalledTimes(1);
    await act(async () => resolve({ items: mk(5, 8), total: 10 }));
    expect(ids()).toHaveLength(8);
    expect(container.querySelector('[data-testid="skeleton"]')).toBeNull();
  });

  it('stops at the last page and shows the end message', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 10 });
    fetchListingBatch.mockResolvedValueOnce({ items: mk(9, 10), total: 10 });
    mount();
    await click();
    await click();
    expect(ids()).toHaveLength(10);
    expect(link()).toBeNull();
    expect(container.textContent).toContain("You're all caught up");
  });

  it('recovers from an API failure without losing products', async () => {
    fetchListingBatch.mockRejectedValueOnce(new Error('boom'));
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 10 });
    mount();
    await click();
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
    expect(ids()).toHaveLength(4);
    expect(link()!.textContent).toBe('Try again');
    await click();
    expect(ids()).toHaveLength(8);
    expect(container.querySelector('[role="alert"]')).toBeNull();
  });

  it('renders no pagination chrome for a single page', () => {
    mount({ total: 4 });
    expect(link()).toBeNull();
    expect(container.textContent).not.toContain('caught up');
  });

  it('entering at page 2 links back to page 1 and numbers the range correctly', () => {
    mount({ initialProducts: mk(5, 8), page: 2, searchParams: { page: '2' }, filters: {} });
    expect(container.querySelector('a[rel="prev"]')!.getAttribute('href')).toBe('/categories/cars');
    expect(link()!.getAttribute('href')).toBe('/categories/cars?page=3');
    expect(container.textContent).toContain('Showing 5–8 of 10 products');
  });

  it('auto-loads on scroll for at most two batches, then waits for the button', async () => {
    fetchListingBatch.mockResolvedValue({ items: [], total: 100 });
    fetchListingBatch
      .mockResolvedValueOnce({ items: mk(5, 8), total: 100 })
      .mockResolvedValueOnce({ items: mk(9, 12), total: 100 })
      .mockResolvedValueOnce({ items: mk(13, 16), total: 100 });
    mount({ total: 100 });
    for (let i = 0; i < 3; i++) {
      await act(async () => observerCallbacks.at(-1)!([{ isIntersecting: true }]));
    }
    expect(fetchListingBatch).toHaveBeenCalledTimes(2);
    await click();
    expect(fetchListingBatch).toHaveBeenCalledTimes(3);
  });

  it('starts over on a fresh visit even if a snapshot exists', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 10 });
    mount();
    await click();
    act(() => root.unmount());
    container.remove();
    mount();
    expect(ids()).toHaveLength(4);
  });

  it('restores loaded batches on Back/Forward', async () => {
    fetchListingBatch.mockResolvedValueOnce({ items: mk(5, 8), total: 10 });
    mount();
    await click();
    act(() => root.unmount());
    container.remove();
    window.dispatchEvent(new PopStateEvent('popstate'));
    mount();
    expect(ids()).toHaveLength(8);
  });
});
