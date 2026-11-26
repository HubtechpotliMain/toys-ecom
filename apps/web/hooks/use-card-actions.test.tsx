// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const SERVER_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_ID = '22222222-2222-4222-8222-222222222222';
const getWishlist = vi.fn();
const addItem = vi.fn();
const removeItem = vi.fn();
let signedIn = false;

vi.mock('@/lib/api', () => ({
  wishlistApi: {
    getWishlist: (...a: unknown[]) => getWishlist(...a),
    addItem: (...a: unknown[]) => addItem(...a),
    removeItem: (...a: unknown[]) => removeItem(...a),
  },
  catalogApi: {},
  authApi: {},
}));
vi.mock('@/lib/auth-client', () => ({
  clientAuth: { hasSessionHint: () => signedIn, getGuestId: () => 'guest-1' },
}));

import { useCompareItem, useWishlistItem } from './use-card-actions';
import { useCompareStore, useCompareUI } from '@/stores/compare-store';
import { useWishlistStore } from '@/stores/wishlist-store';

const renders = new Map<string, number>();
const toggles = new Map<string, () => unknown>();
const card = (id: string) => ({ id, slug: id, name: id, pricing: { sellingPrice: '100' } }) as never;

function Heart({ variantId }: { variantId: string }) {
  renders.set(variantId, (renders.get(variantId) ?? 0) + 1);
  const { wishlisted, toggle } = useWishlistItem(variantId);
  toggles.set(variantId, () => toggle({ variantId, card: card(variantId) }));
  return <span data-heart={variantId} data-on={wishlisted ? '1' : '0'} />;
}
function Compare({ productId }: { productId: string }) {
  renders.set(`c:${productId}`, (renders.get(`c:${productId}`) ?? 0) + 1);
  const { compared, toggle } = useCompareItem(productId);
  toggles.set(`c:${productId}`, () => toggle({ productId, slug: productId, name: productId, imageUrl: null, basePrice: '1' }));
  return <span data-compare={productId} data-on={compared ? '1' : '0'} />;
}

let container: HTMLDivElement;
let root: Root;
let client: QueryClient;
const on = (attr: string, id: string) => container.querySelector(`[data-${attr}="${id}"]`)!.getAttribute('data-on');
// React Query tells its observers on the next macrotask.
const flush = () => act(async () => void (await new Promise((r) => setTimeout(r, 0))));

beforeEach(() => {
  signedIn = false;
  renders.clear();
  toggles.clear();
  getWishlist.mockReset().mockResolvedValue({ data: [] });
  addItem.mockReset();
  removeItem.mockReset();
  window.localStorage.clear();
  useWishlistStore.setState({ guestItems: [], recentlyAdded: [] });
  useCompareStore.setState({ items: [] });
  useCompareUI.setState({ isOpen: false });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const mount = (children: React.ReactNode) => act(async () => root.render(<QueryClientProvider client={client}>{children}</QueryClientProvider>));

describe('the heart on a product card', () => {
  it('re-renders only the card that was tapped, not the other cards on the page', async () => {
    const ids = Array.from({ length: 30 }, (_, i) => `listing-p${i}`);
    await mount(ids.map((id) => <Heart key={id} variantId={id} />));
    await flush();
    const before = new Map(renders);
    await act(async () => void (await toggles.get('listing-p7')!()));
    expect(on('heart', 'listing-p7')).toBe('1');
    for (const id of ids) {
      const extra = renders.get(id)! - before.get(id)!;
      // The tapped card renders again; the 29 others do not render at all.
      expect(extra, id).toBe(id === 'listing-p7' ? 1 : 0);
    }
  });

  it('asks the server for the wishlist once for the whole page, however many cards there are', async () => {
    await mount(Array.from({ length: 30 }, (_, i) => <Heart key={i} variantId={`listing-p${i}`} />));
    await flush();
    expect(getWishlist).toHaveBeenCalledTimes(1);
    // A later batch of cards does not ask again.
    await mount(Array.from({ length: 54 }, (_, i) => <Heart key={i} variantId={`listing-p${i}`} />));
    await flush();
    expect(getWishlist).toHaveBeenCalledTimes(1);
  });

  it('shows what the server already has, and toggles it there (the same code useWishlist runs)', async () => {
    getWishlist.mockResolvedValue({ data: [{ id: 'w1', variantId: SERVER_ID }] });
    removeItem.mockResolvedValue({ data: [] });
    addItem.mockResolvedValue({ data: [{ id: 'w2', variantId: OTHER_ID }] });
    await mount(
      <>
        <Heart variantId={SERVER_ID} />
        <Heart variantId={OTHER_ID} />
      </>,
    );
    await flush();
    expect(on('heart', SERVER_ID)).toBe('1');
    expect(on('heart', OTHER_ID)).toBe('0');
    await act(async () => void (await toggles.get(SERVER_ID)!()));
    expect(removeItem).toHaveBeenCalledWith('w1', null, 'guest-1');
    await flush();
    expect(on('heart', SERVER_ID)).toBe('0');
    await act(async () => void (await toggles.get(OTHER_ID)!()));
    expect(addItem).toHaveBeenCalledWith(OTHER_ID, null, 'guest-1');
    await flush();
    expect(on('heart', OTHER_ID)).toBe('1');
  });

  it('for a signed-in shopper uses the session, under the same cache key as the full wishlist', async () => {
    signedIn = true;
    getWishlist.mockResolvedValue({ data: [{ id: 'w1', variantId: SERVER_ID }] });
    await mount(<Heart variantId={SERVER_ID} />);
    await flush();
    expect(getWishlist).toHaveBeenCalledWith('http-only-cookie', 'guest-1');
    expect(client.getQueryData(['wishlist', 'http-only-cookie'])).toEqual([{ id: 'w1', variantId: SERVER_ID }]);
    expect(on('heart', SERVER_ID)).toBe('1');
  });

  it('keeps a listing card (no real variant yet) in this browser, on and off again', async () => {
    await mount(<Heart variantId="listing-p1" />);
    await act(async () => void (await toggles.get('listing-p1')!()));
    expect(on('heart', 'listing-p1')).toBe('1');
    expect(addItem).not.toHaveBeenCalled();
    await act(async () => void (await toggles.get('listing-p1')!()));
    expect(on('heart', 'listing-p1')).toBe('0');
  });
});

describe('compare on a product card', () => {
  it('re-renders only the card whose answer changed, and opens the comparison', async () => {
    await mount(
      <>
        <Compare productId="a" />
        <Compare productId="b" />
      </>,
    );
    const before = new Map(renders);
    act(() => void toggles.get('c:a')!());
    expect(on('compare', 'a')).toBe('1');
    expect(useCompareUI.getState().isOpen).toBe(true);
    expect(renders.get('c:a')! - before.get('c:a')!).toBe(1);
    expect(renders.get('c:b')! - before.get('c:b')!).toBe(0);
    act(() => void toggles.get('c:a')!());
    expect(on('compare', 'a')).toBe('0');
  });

  it('says no when the comparison is full', async () => {
    useCompareStore.setState({ items: ['w', 'x', 'y', 'z'].map((p) => ({ productId: p, slug: p, name: p, imageUrl: null, basePrice: '1' })) });
    await mount(<Compare productId="a" />);
    let ok: unknown;
    act(() => void (ok = toggles.get('c:a')!()));
    expect(ok).toBe(false);
    expect(on('compare', 'a')).toBe('0');
  });
});
