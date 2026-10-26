// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));
// The dialog primitive is exercised elsewhere; here only the sheet contents matter.
vi.mock('@repo/ui/dialog', () => ({
  Dialog: (p: { open: boolean; children: React.ReactNode }) => (p.open ? <div role="dialog">{p.children}</div> : null),
  DialogContent: (p: { children: React.ReactNode }) => <div>{p.children}</div>,
  DialogTitle: (p: { children: React.ReactNode }) => <h2>{p.children}</h2>,
}));

import { SearchMobileControls } from './SearchMobileControls';

const categories = [
  { slug: 'remote-control-rc', name: 'Remote Control (RC)', href: '/categories/remote-control-rc', count: 31, kind: 'category' as const },
  { slug: 'diecast-toys', name: 'Diecast Toys', href: '/categories/diecast-toys', count: 29, kind: 'category' as const },
];

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  push.mockClear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const button = (text: string) =>
  Array.from(container.querySelectorAll('button')).find((b) => b.textContent?.replace(/\s+/g, ' ').trim().startsWith(text))!;
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent('click', { bubbles: true })));

describe('SearchMobileControls', () => {
  it('shows the applied-filter count on the Filter button', () => {
    act(() => root.render(<SearchMobileControls state={{ q: 'gaadi', category: 'diecast-toys', maxPrice: '250' }} categories={categories} />));
    expect(button('Filter').textContent).toContain('2');
  });

  it('applies sort immediately and keeps the other parameters', () => {
    act(() => root.render(<SearchMobileControls state={{ q: 'gaadi', category: 'diecast-toys' }} categories={categories} />));
    click(button('Sort'));
    click(button('Price — Low to High'));
    expect(push).toHaveBeenCalledWith('/search?q=gaadi&sort=price_asc&category=diecast-toys');
  });

  it('drafts filters and only navigates on Apply', () => {
    act(() => root.render(<SearchMobileControls state={{ q: 'gaadi', sort: 'popularity' }} categories={categories} />));
    click(button('Filter'));
    click(button('Remote Control (RC)'));
    click(button('Price'));
    click(button('₹250 – ₹500'));
    expect(push).not.toHaveBeenCalled();
    click(button('Apply'));
    expect(push).toHaveBeenCalledWith(
      '/search?q=gaadi&sort=popularity&category=remote-control-rc&minPrice=250&maxPrice=500',
      { scroll: true },
    );
  });

  it('Clear all empties the draft; closing without Apply changes nothing', () => {
    act(() => root.render(<SearchMobileControls state={{ q: 'gaadi', category: 'diecast-toys' }} categories={categories} />));
    click(button('Filter'));
    click(button('Clear all'));
    expect(button('Apply').textContent).toBe('Apply');
    click(container.querySelector('[aria-label="Close filters"]')!);
    expect(push).not.toHaveBeenCalled();
    expect(container.querySelector('[role="dialog"]')).toBeNull();
  });
});
