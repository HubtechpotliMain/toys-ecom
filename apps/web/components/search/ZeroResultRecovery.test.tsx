// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const getNav = vi.fn();
const trackFirstParty = vi.fn();

vi.mock('@/lib/api', () => ({ discoveryApi: { getNav: () => getNav() } }));
vi.mock('@/lib/analytics/first-party', () => ({ trackFirstParty: (...a: unknown[]) => trackFirstParty(...a) }));
vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/components/common/EmptyState', () => ({
  EmptyState: ({ title, description, actionHref, actionRecovery }: { title: string; description?: string; actionHref?: string; actionRecovery?: string }) => (
    <div data-testid="empty" data-href={actionHref}>
      <h2>{title}</h2>
      <p>{description}</p>
      <a href={actionHref} data-recovery={actionRecovery}>
        action
      </a>
    </div>
  ),
}));

import { ZeroResultRecovery } from './ZeroResultRecovery';
import { GIFT_STATION_LINKS } from '@/lib/mobile-station-nav';

const SEARCH_ID = '11111111-1111-4111-8111-111111111111';
const NAV = {
  data: {
    age: [],
    occasion: [],
    trending: [],
    interest: [{ id: 'i1', type: 'interest', slug: 'stem', name: 'STEM', icon: null, imageUrl: null, emoji: '🔬' }],
    budget: [
      { id: 'b1', type: 'budget', slug: 'under-299', name: 'Under ₹299', icon: null, imageUrl: null },
      { id: 'b2', type: 'budget', slug: '300-499', name: '₹300–499', icon: null, imageUrl: null },
    ],
  },
};
const RESULTS = {
  searchId: SEARCH_ID,
  trending: ['remote car', 'teddy bear'],
  browseCategories: [
    { slug: 'remote-control-rc', name: 'Remote Control & RC', href: '/categories/remote-control-rc', count: 1087 },
    { slug: 'diecast', name: 'Diecast', href: '/categories/diecast', count: 40 },
  ],
};

let container: HTMLDivElement;
let root: Root;

async function mount(over: Partial<Parameters<typeof ZeroResultRecovery>[0]> = {}) {
  // An async server component: resolve it, then render what it returned.
  const element = await ZeroResultRecovery({ query: 'xyzzy', state: { q: 'xyzzy' }, results: RESULTS, hasFilters: false, ...over });
  act(() => root.render(element));
}
const hrefs = (kind: string) => [...container.querySelectorAll(`a[data-recovery="${kind}"]`)].map((a) => a.getAttribute('href'));

beforeEach(() => {
  getNav.mockReset().mockResolvedValue(NAV);
  trackFirstParty.mockReset();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('a search that found nothing', () => {
  it('says so plainly and offers every way onward, each a real place in the shop', async () => {
    await mount();
    expect(container.querySelector('h2')!.textContent).toBe('No results for “xyzzy”');
    expect(container.textContent).toContain('Kuch nahi mila');
    // "Browse all categories" (the main button) and the two categories with real counts.
    // Interest pages are NOT offered: the navigation has no counts for them and one may be empty.
    expect(hrefs('category')).toEqual(['/categories', '/categories/remote-control-rc', '/categories/diecast']);
    expect(container.textContent).not.toContain('Popular interests');
    expect(hrefs('shop_by_age')).toContain('/explore/age/3-5-years');
    expect(hrefs('shop_by_budget')).toEqual(['/explore/budget/under-299', '/explore/budget/300-499']);
    expect(hrefs('gift_finder')).toEqual(['/explore/gift-finder']);
    expect(hrefs('assistant')).toEqual(['/explore/assistant']);
    expect(hrefs('trending')).toEqual(['/search?q=remote+car', '/search?q=teddy+bear']);
  });

  it('shows each category with the real count, in Indian digit grouping, readable by a screen reader', async () => {
    await mount();
    const first = container.querySelector('a[data-recovery="category"][href^="/categories/"]')!;
    expect(first.textContent).toBe('Remote Control & RC1,087 toys');
    expect(first.querySelector('.sr-only')!.textContent).toBe(' toys');
  });

  it('never shows a product, and leaves out any block it has no real data for', async () => {
    getNav.mockRejectedValue(new Error('down'));
    await mount({ results: { searchId: SEARCH_ID, trending: [], browseCategories: undefined } });
    expect(container.querySelector('[data-card], [data-id]')).toBeNull();
    expect(container.textContent).not.toContain('Browse a category');
    expect(container.textContent).not.toContain('Shop by budget');
    expect(container.textContent).not.toContain('Popular searches');
    // Age pages and the two guides need no data: they are always there.
    expect(hrefs('shop_by_age').length).toBeGreaterThan(3);
    expect(hrefs('gift_finder')).toHaveLength(1);
  });

  it('with filters applied, only offers to clear them (the words did match something)', async () => {
    await mount({ hasFilters: true, state: { q: 'car', sort: 'price_asc', maxPrice: '50' } });
    expect(container.querySelector('h2')!.textContent).toBe('No products match these filters');
    expect(container.querySelector('[data-testid="empty"]')!.getAttribute('data-href')).toBe('/search?q=car&sort=price_asc');
    // The one way out, "Clear filters", is counted too.
    expect(hrefs('retry')).toEqual(['/search?q=car&sort=price_asc']);
    container.querySelectorAll<HTMLAnchorElement>('a').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
    act(() => container.querySelector<HTMLAnchorElement>('a[data-recovery="retry"]')!.click());
    expect(trackFirstParty).toHaveBeenCalledWith('search.recovery_click', { surface: 'search', kind: 'retry', searchId: SEARCH_ID });
    expect(getNav).not.toHaveBeenCalled();
  });

  it('records which way out was taken, by block name and search id only', async () => {
    await mount();
    container.querySelectorAll<HTMLAnchorElement>('a').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));
    act(() => container.querySelector<HTMLAnchorElement>('a[data-recovery="shop_by_budget"]')!.click());
    expect(trackFirstParty).toHaveBeenCalledTimes(1);
    expect(trackFirstParty).toHaveBeenCalledWith('search.recovery_click', { surface: 'search', kind: 'shop_by_budget', searchId: SEARCH_ID });
    // The typed words are in no event.
    expect(JSON.stringify(trackFirstParty.mock.calls)).not.toContain('xyzzy');
    // A click on the count inside a chip still counts for the chip.
    act(() => (container.querySelector('a[data-recovery="category"] span') as HTMLElement).click());
    expect(trackFirstParty).toHaveBeenLastCalledWith('search.recovery_click', expect.objectContaining({ kind: 'category' }));
    // A click that is not on a way out records nothing, and neither does a right-click on one.
    act(() => container.querySelector('h2')!.click());
    act(() => void container.querySelector('a[data-recovery="trending"]')!.dispatchEvent(new MouseEvent('auxclick', { bubbles: true, button: 2 })));
    expect(trackFirstParty).toHaveBeenCalledTimes(2);
    // The main button is a way out like the others.
    act(() => container.querySelector<HTMLAnchorElement>('a[data-recovery="category"][href="/categories"]')!.click());
    expect(trackFirstParty).toHaveBeenLastCalledWith('search.recovery_click', expect.objectContaining({ kind: 'category' }));
  });

  it('keeps every tap target at least 44 px tall', async () => {
    await mount();
    // (The main button is the shared Button component, stood in for here; it is not this file's markup.)
    for (const a of container.querySelectorAll('a[data-recovery]')) {
      if (!a.closest('[data-testid="empty"]')) expect(a.className).toMatch(/min-h-11/);
    }
  });
});

describe('gift links in the navigation', () => {
  it('lead to pages that exist, not to the three that did not', () => {
    const dead = ['/collections/birthday-gifts', '/collections/return-gifts', '/collections/festival-gifts', '/collections/festive-gifts', '/collections/gift-ideas', '/products?category=return-gifts'];
    for (const link of GIFT_STATION_LINKS) expect(dead).not.toContain(link.href);
    expect(GIFT_STATION_LINKS.map((l) => l.href)).toEqual(['/explore/occasion/birthday-gifts', '/explore/occasion/return-gifts', '/explore/gift-finder']);
  });
});
