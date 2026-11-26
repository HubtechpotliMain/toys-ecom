// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { SearchResult } from '@/lib/api-types';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('next/link', () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@/lib/api', () => ({ searchApi: { event: vi.fn(async () => null) } }));
vi.mock('@/lib/analytics/first-party', () => ({ trackFirstParty: vi.fn() }));

import { SearchNotices } from './SearchResultsParts';

const base = {
  products: [],
  categories: [],
  brands: [],
  suggestions: [],
  trending: [],
  query: 'doll under 500',
  total: 12,
} as unknown as SearchResult;

let container: HTMLDivElement;
let root: Root;
const render = (results: Partial<SearchResult>) =>
  act(() => root.render(<SearchNotices results={{ ...base, ...results } as SearchResult} state={{ q: results.query ?? base.query }} />));

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe('what the search read out of the words', () => {
  it('says what it read, and offers the product word on its own in one tap', () => {
    render({ effectiveQuery: 'doll', intent: { labels: ['Under ₹500', 'Age 5 years'], maxPrice: 500 } });
    expect(container.textContent).toContain('We read this as:');
    expect(container.textContent).toContain('Under ₹500');
    expect(container.textContent).toContain('Age 5 years');
    const undo = container.querySelector<HTMLAnchorElement>('a[href^="/search"]')!;
    expect(undo.getAttribute('href')).toBe('/search?q=doll');
    expect(undo.textContent).toContain('Search “doll” without these');
  });

  it('says nothing when there was nothing to read', () => {
    render({ query: 'doll', effectiveQuery: 'doll', intent: null });
    expect(container.textContent).not.toContain('We read this as');
  });

  it('offers no way back when the reading IS the whole search (nothing would be left to search for)', () => {
    render({ query: '5 saal ke bacche ke liye khilona', effectiveQuery: '', intent: { labels: ['Age 5 years'] } });
    expect(container.textContent).not.toContain('We read this as');
  });

  it('stays out of the way of the partial-match notice, which already names the reading', () => {
    render({ effectiveQuery: 'doll', relaxed: true, relaxedBy: 'filters', intent: { labels: ['Under ₹500'], maxPrice: 500 } });
    expect(container.textContent).not.toContain('We read this as');
    expect(container.textContent).toContain('Showing toys that fit: Under ₹500');
  });
});
