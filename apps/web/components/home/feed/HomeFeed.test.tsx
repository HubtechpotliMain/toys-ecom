// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const fetchHomeFeed = vi.fn();
const startHomeFeed = vi.fn();
const storedFirstPage = vi.fn();
const listProps = vi.fn();
let consent: { analytics: boolean; marketing: boolean } | null = null;
let traversal = false;

vi.mock('@/lib/home-feed', () => ({
  HOME_FEED_PAGE_SIZE: 24,
  fetchHomeFeed: (...a: unknown[]) => fetchHomeFeed(...a),
  startHomeFeed: (...a: unknown[]) => startHomeFeed(...a),
  storedFirstPage: (...a: unknown[]) => storedFirstPage(...a),
}));
vi.mock('@/lib/analytics/consent', () => ({ CONSENT_CHANGED_EVENT: 'kj:consent-changed', readConsent: () => consent }));
vi.mock('@/hooks/use-load-more-products', () => ({ isHistoryTraversal: () => traversal }));
vi.mock('@/components/products/ProductListingLoadMore', () => ({
  ProductListingLoadMore: (props: { initialProducts: unknown[] }) => {
    listProps(props);
    return <div data-list={props.initialProducts.length} />;
  },
}));
vi.mock('@/components/products/card/ProductCardSkeleton', () => ({ ProductCardSkeleton: () => <div data-skeleton /> }));

import { RolloutFlagsProvider } from '@/components/flags/RolloutFlags';
import { HomeFeed } from './HomeFeed';

const page = (personalised: boolean) => ({ items: [{ id: 'a' }, { id: 'b' }], nextCursor: 'c2', total: 50, personalised });

interface Watcher {
  cb: (entries: Array<{ isIntersecting: boolean }>) => void;
  options?: { rootMargin?: string };
}
let watchers: Watcher[] = [];
let container: HTMLDivElement;
let root: Root;

const render = (flag: 'on' | 'off') =>
  act(async () =>
    root.render(
      <RolloutFlagsProvider values={{ PLP_CONTINUOUS_SCROLL: 'off', HOME_FEED_ENABLED: flag }}>
        <HomeFeed />
      </RolloutFlagsProvider>,
    ),
  );
const comeNear = () => act(async () => watchers.at(-1)!.cb([{ isIntersecting: true }]));

beforeEach(() => {
  consent = null;
  traversal = false;
  fetchHomeFeed.mockReset().mockResolvedValue({ data: page(false) });
  startHomeFeed.mockReset();
  storedFirstPage.mockReset().mockReturnValue(null);
  listProps.mockReset();
  watchers = [];
  (globalThis as unknown as { IntersectionObserver: unknown }).IntersectionObserver = class {
    constructor(cb: Watcher['cb'], options?: Watcher['options']) {
      watchers.push({ cb, options });
    }
    observe() {}
    disconnect() {}
  };
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('the home feed section', () => {
  it('is not there at all while the flag is off: no markup, no request, no observer', async () => {
    await render('off');
    expect(container.innerHTML).toBe('');
    expect(fetchHomeFeed).not.toHaveBeenCalled();
    expect(watchers).toHaveLength(0);
  });

  it('asks for nothing until the shopper is within a screen of it', async () => {
    await render('on');
    expect(fetchHomeFeed).not.toHaveBeenCalled();
    expect(watchers.at(-1)!.options!.rootMargin).toBe('0px 0px 100% 0px');
    // Placeholders in the products' own shape hold the place meanwhile.
    expect(container.querySelectorAll('[data-skeleton]')).toHaveLength(8);
    await comeNear();
    expect(fetchHomeFeed).toHaveBeenCalledTimes(1);
  });

  it('without consent asks for the shared feed and calls it what it is', async () => {
    await render('on');
    await comeNear();
    expect(fetchHomeFeed).toHaveBeenCalledWith(expect.objectContaining({ personal: false }));
    expect(container.querySelector('h2')!.textContent).toBe('Popular toys');
    expect(container.textContent).not.toContain('Aapke liye');
  });

  it('does not count analytics consent as consent to personalise', async () => {
    consent = { analytics: true, marketing: false };
    await render('on');
    await comeNear();
    expect(fetchHomeFeed).toHaveBeenCalledWith(expect.objectContaining({ personal: false }));
  });

  it('with consent asks for a personal feed, but says "for you" only if the API says it really is', async () => {
    consent = { analytics: true, marketing: true };
    await render('on');
    await comeNear();
    expect(fetchHomeFeed).toHaveBeenCalledWith(expect.objectContaining({ personal: true }));
    // Consent given, but this shopper has no history yet: still "Popular toys".
    expect(container.querySelector('h2')!.textContent).toBe('Popular toys');
  });

  it('says "Aapke liye" when the order really leans on what this shopper viewed', async () => {
    consent = { analytics: true, marketing: true };
    fetchHomeFeed.mockResolvedValue({ data: page(true) });
    await render('on');
    await comeNear();
    expect(container.querySelector('h2')!.textContent).toBe('Aapke liye');
  });

  it('hands the first page to the shared list: continuous, no page links, counted as the home feed', async () => {
    await render('on');
    await comeNear();
    expect(startHomeFeed).toHaveBeenCalledWith(false, page(false));
    expect(listProps.mock.calls.at(-1)![0]).toMatchObject({
      page: 1,
      limit: 24,
      total: 50,
      source: { kind: 'feed' },
      paged: false,
      always: true,
      surface: 'home_feed',
      listId: 'popular',
      pathname: '/',
    });
    expect(container.querySelector('[data-skeleton]')).toBeNull();
  });

  it('follows a change of consent: the shared feed is replaced by a personal request', async () => {
    await render('on');
    await comeNear();
    consent = { analytics: true, marketing: true };
    await act(async () => void window.dispatchEvent(new Event('kj:consent-changed')));
    expect(fetchHomeFeed).toHaveBeenLastCalledWith(expect.objectContaining({ personal: true }));
  });

  it('offers "Try again" when the feed cannot be loaded, and tries again', async () => {
    fetchHomeFeed.mockRejectedValueOnce(new Error('offline'));
    await render('on');
    await comeNear();
    expect(container.textContent).toContain('We couldn’t load more toys just now.'.replace('’', "'"));
    fetchHomeFeed.mockResolvedValueOnce({ data: page(false) });
    await act(async () => container.querySelector('button')!.click());
    expect(fetchHomeFeed).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[data-list]')).not.toBeNull();
  });

  it('treats an empty feed as a failure, not as "that is everything"', async () => {
    fetchHomeFeed.mockResolvedValueOnce({ data: { items: [], nextCursor: null, total: 0, personalised: false } });
    await render('on');
    await comeNear();
    expect(container.querySelector('button')!.textContent).toBe('Try again');
    expect(listProps).not.toHaveBeenCalled();
  });

  it('coming Back, rebuilds itself at once from the tab’s own copy, without a request', async () => {
    traversal = true;
    storedFirstPage.mockReturnValue(page(false));
    await render('on');
    expect(container.querySelector('[data-list]')).not.toBeNull();
    expect(fetchHomeFeed).not.toHaveBeenCalled();
  });

  it('on a fresh visit does not use that copy: the feed is not built until the shopper gets near', async () => {
    storedFirstPage.mockReturnValue(page(false));
    await render('on');
    expect(container.querySelector('[data-list]')).toBeNull();
    expect(storedFirstPage).not.toHaveBeenCalled();
  });
});
