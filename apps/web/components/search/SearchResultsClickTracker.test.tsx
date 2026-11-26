// @vitest-environment jsdom
/* eslint-disable @next/next/no-html-link-for-pages -- plain anchors stand in for product cards; nothing navigates in jsdom */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const searchEvent = vi.fn().mockResolvedValue(undefined);
const trackFirstParty = vi.fn();
const rememberSearchClick = vi.fn();

vi.mock('@/lib/api', () => ({ searchApi: { event: (...args: unknown[]) => searchEvent(...args) } }));
vi.mock('@/lib/analytics/first-party', () => ({ trackFirstParty: (...args: unknown[]) => trackFirstParty(...args) }));
vi.mock('@/lib/search/search-attribution', () => ({ rememberSearchClick: (...args: unknown[]) => rememberSearchClick(...args) }));

import { SearchViewBeacon } from '@/components/analytics/FirstPartyBeacons';
import { SearchResultsClickTracker } from './SearchResultsClickTracker';

const products = [
  { id: 'p-1', slug: 'red-rc-car' },
  { id: 'p-2', slug: 'teddy-bear' },
];

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  searchEvent.mockClear();
  trackFirstParty.mockClear();
  rememberSearchClick.mockClear();
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

function renderTracker(searchId?: string, offset = 0) {
  act(() => {
    root.render(
      <SearchResultsClickTracker query="rc car" products={products} offset={offset} searchId={searchId}>
        <a href="/products/red-rc-car">Red RC Car</a>
        <a href="/products/teddy-bear">
          <span id="inner">Teddy Bear</span>
        </a>
        <a href="/categories/remote-control-rc">Category</a>
      </SearchResultsClickTracker>,
    );
  });
}

describe('search result click tracking', () => {
  it('reports the product, its position and the search it came from, with ids only', () => {
    renderTracker('11111111-1111-4111-8111-111111111111');
    act(() => {
      (host.querySelector('#inner') as HTMLElement).click();
    });
    expect(trackFirstParty).toHaveBeenCalledTimes(1);
    expect(trackFirstParty).toHaveBeenCalledWith('list.click', {
      surface: 'search',
      searchId: '11111111-1111-4111-8111-111111111111',
      productId: 'p-2',
      position: 2,
    });
    // The words the shopper typed are not in the first-party event.
    expect(JSON.stringify(trackFirstParty.mock.calls[0])).not.toContain('rc car');
    // The existing search click (which the search report uses) is still sent.
    expect(searchEvent).toHaveBeenCalledWith(expect.objectContaining({ type: 'click', productId: 'p-2', position: 2 }));
    expect(rememberSearchClick).toHaveBeenCalledTimes(1);
  });

  it('counts position from the start of the whole result list on later pages', () => {
    renderTracker(undefined, 24);
    act(() => {
      (host.querySelector('a[href="/products/red-rc-car"]') as HTMLElement).click();
    });
    expect(trackFirstParty).toHaveBeenCalledWith('list.click', { surface: 'search', searchId: undefined, productId: 'p-1', position: 25 });
  });

  it('ignores clicks that are not on a product', () => {
    renderTracker('s-1');
    act(() => {
      (host.querySelector('a[href="/categories/remote-control-rc"]') as HTMLElement).click();
    });
    expect(trackFirstParty).not.toHaveBeenCalled();
    expect(searchEvent).not.toHaveBeenCalled();
  });
});

describe('search view beacon', () => {
  it('ties the search to the visit by id, once', () => {
    act(() => {
      root.render(<SearchViewBeacon searchId="s-1" total={42} />);
    });
    act(() => {
      root.render(<SearchViewBeacon searchId="s-1" total={42} />);
    });
    expect(trackFirstParty).toHaveBeenCalledTimes(1);
    expect(trackFirstParty).toHaveBeenCalledWith('search.viewed', { surface: 'search', searchId: 's-1', total: 42 });
  });

  it('sends nothing when the page has no search id (page 2, or a search that is not logged)', () => {
    act(() => {
      root.render(<SearchViewBeacon searchId={undefined} total={42} />);
    });
    expect(trackFirstParty).not.toHaveBeenCalled();
  });
});
