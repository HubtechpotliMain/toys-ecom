// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SearchView } from '@repo/types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const getProducts = vi.fn();
const mounts = vi.fn();
const unmounts = vi.fn();
let query = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(query),
}));
vi.mock('@/lib/api', () => ({ discoveryApi: { getProducts: (...a: unknown[]) => getProducts(...a) } }));
vi.mock('@repo/ui/button', () => ({
  Button: ({ children, onClick }: { children: React.ReactNode; onClick?: () => void }) => <button onClick={onClick}>{children}</button>,
}));
vi.mock('@/components/products/ProductCard', () => ({
  ProductCard: ({ product }: { product: { id: string } }) => <div data-old-card={product.id} />,
}));
vi.mock('@/lib/product-view/adapters', () => ({ toProductCardProduct: (p: unknown) => p }));
vi.mock('@/components/products/ProductListingLoadMore', () => ({
  // Stands in for the real list: records each mount, and what it was asked to continue.
  ProductListingLoadMore: (props: Record<string, unknown> & { initialProducts: SearchView[] }) => {
    useEffect(() => {
      mounts(props);
      return () => unmounts();
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    return <div data-list={props.initialProducts.length} />;
  },
}));

import { RolloutFlagsProvider } from '@/components/flags/RolloutFlags';
import { DiscoveryProductSection } from './DiscoveryProductSection';

const mk = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => ({ id: `p${from + i}`, slug: `toy-${from + i}` }) as unknown as SearchView);

let container: HTMLDivElement;
let root: Root;
const render = (products: SearchView[], flag: 'on' | 'off' = 'on', total = 60) =>
  act(async () =>
    root.render(
      <RolloutFlagsProvider values={{ PLP_CONTINUOUS_SCROLL: flag, HOME_FEED_ENABLED: 'off' }}>
        <DiscoveryProductSection type="age" slug="3-5-years" initialProducts={products} total={total} brands={[]} />
      </RolloutFlagsProvider>,
    ),
  );

beforeEach(() => {
  query = '';
  getProducts.mockReset();
  mounts.mockReset();
  unmounts.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('age and interest pages', () => {
  it('mount the continuing list ONCE: a second mount would throw away what Back just restored', async () => {
    await render(mk(1, 20));
    expect(mounts).toHaveBeenCalledTimes(1);
    expect(unmounts).not.toHaveBeenCalled();
  });

  it('continue with the page size and (no) filters the first page was fetched with', async () => {
    await render(mk(1, 20));
    expect(mounts.mock.calls[0]![0]).toMatchObject({
      page: 1,
      limit: 20,
      total: 60,
      source: { kind: 'discovery', type: 'age', slug: '3-5-years' },
      filters: {},
      pathname: '/explore/age/3-5-years',
      paged: false,
      listId: 'age_3-5-years',
    });
  });

  it('start a new list when the server sends a new first page', async () => {
    const first = mk(1, 20);
    await render(first);
    await render(first); // the same page again (a re-render): nothing restarts
    expect(mounts).toHaveBeenCalledTimes(1);
    await render(mk(21, 40));
    expect(mounts).toHaveBeenCalledTimes(2);
    expect(mounts.mock.calls[1]![0].initialProducts[0].id).toBe('p21');
  });

  it('continue a filtered list with the same filters and the larger page size it was fetched with', async () => {
    query = 'sort=price_asc&maxPrice=500';
    getProducts.mockResolvedValue({ data: mk(101, 148), meta: { total: 90 } });
    await render(mk(1, 20));
    await act(async () => undefined);
    expect(getProducts).toHaveBeenCalledWith('age', '3-5-years', expect.objectContaining({ sort: 'price_asc', maxPrice: 500, limit: 48 }));
    const last = mounts.mock.calls.at(-1)![0];
    expect(last).toMatchObject({ limit: 48, total: 90, filters: { sort: 'price_asc', maxPrice: 500 } });
    expect(last.initialProducts).toHaveLength(48);
    // The storage key must tell the filtered list from the unfiltered one.
    expect(last.searchParams).toMatchObject({ sort: 'price_asc', maxPrice: '500' });
  });

  it('are exactly as before while the flag is off', async () => {
    await render(mk(1, 20), 'off');
    expect(mounts).not.toHaveBeenCalled();
    expect(container.querySelectorAll('[data-old-card]')).toHaveLength(20);
    expect(container.textContent).toContain('Showing 20 of 60 products');
  });
});
