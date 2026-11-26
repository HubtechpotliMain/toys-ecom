// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// jsdom has no layout engine.
Element.prototype.scrollIntoView = () => {};

/**
 * Tapping a search result on mobile used to do nothing.
 *
 * The overlay pushes a history entry when it opens so hardware Back closes it.
 * Selecting a result ran `closeOverlay()`, which popped that entry with
 * `history.back()` — while <Link> was pushing the product route in the very
 * same click. The queued traversal is applied after the push, so the shopper
 * was thrown straight back to the page they searched from.
 *
 * The fix: the navigation consumes the entry itself (links inside the overlay
 * replace it), and the navigating close never pops.
 */

const back = vi.fn();
const routerReplace = vi.fn();
const routerPush = vi.fn();
const linkProps: Array<Record<string, unknown>> = [];

const close = vi.fn();
vi.mock('@/stores/search-overlay-store', () => ({
  useSearchOverlay: (selector?: (s: Record<string, unknown>) => unknown) => {
    const state = { isOpen: true, close, open: vi.fn(), initialQuery: '', currentQuery: '', setCurrentQuery: vi.fn() };
    return selector ? selector(state) : state;
  },
}));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: routerPush, replace: routerReplace, prefetch: () => undefined }),
}));
vi.mock('next/link', () => ({
  default: (props: Record<string, unknown>) => {
    linkProps.push(props);
    return (
      <a
        data-replace={String(props.replace ?? false)}
        onClick={(e) => {
          // jsdom would otherwise try to perform a real navigation.
          e.preventDefault();
          (props.onClick as (() => void) | undefined)?.();
        }}
        href={props.href as string}
        className={props.className as string | undefined}
        tabIndex={props.tabIndex as number | undefined}
      >
        {props.children as React.ReactNode}
      </a>
    );
  },
}));
vi.mock('next/image', () => ({ default: () => null }));
vi.mock('@repo/ui/dialog', () => ({
  Dialog: (p: { children: React.ReactNode }) => <div>{p.children}</div>,
  DialogContent: (p: { children: React.ReactNode }) => <div>{p.children}</div>,
  DialogTitle: (p: { children: React.ReactNode }) => <h2>{p.children}</h2>,
}));
vi.mock('@/components/search/overlay/SearchInput', () => ({
  SearchInput: (p: { onKeyDown: (e: unknown) => void }) => (
    <input data-field="search" onKeyDown={p.onKeyDown as never} readOnly />
  ),
}));
vi.mock('@/lib/api', () => ({
  searchApi: {
    autocomplete: vi.fn(async () => ({
      data: {
        query: 'fire',
        correctedQuery: null,
        didYouMean: null,
        queries: [],
        categories: [],
        brands: [],
        products: [
          {
            id: 'p1',
            slug: 'city-fire-truck',
            name: 'City Fire Truck',
            pricing: { sellingPrice: '1299', mrp: '1499' },
            thumbnailUrl: null,
          },
        ],
        total: 1,
        engine: 'meilisearch',
        degraded: false,
      },
    })),
    trending: vi.fn(async () => ({ data: { trending: [] } })),
    event: vi.fn(async () => null),
  },
}));

import { SearchOverlay } from './SearchOverlay';

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  back.mockClear();
  routerPush.mockClear();
  routerReplace.mockClear();
  close.mockClear();
  linkProps.length = 0;
  window.localStorage.clear();
  vi.spyOn(window.history, 'back').mockImplementation(back);
  vi.spyOn(window.history, 'pushState').mockImplementation(() => {});
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(<SearchOverlay />));
});

afterEach(() => {
  act(() => root?.unmount());
  container?.remove();
  container = null;
  root = null;
  vi.restoreAllMocks();
});


describe('SearchOverlay before anything is typed', () => {
  it('is a listbox whose every choice is an option inside a named group', () => {
    const listbox = container!.querySelector('[role="listbox"]')!;
    const options = [...listbox.querySelectorAll('[role="option"]')];
    // Trending, passions, ages and brands are all there with no history yet.
    expect(options.length).toBeGreaterThan(10);
    for (const option of options) {
      expect(option.id, option.textContent ?? '').not.toBe('');
      expect(option.getAttribute('aria-selected')).toBe('false');
      const group = option.closest('[role="group"]');
      expect(group, option.textContent ?? '').not.toBeNull();
      const heading = document.getElementById(group!.getAttribute('aria-labelledby')!);
      expect(heading?.textContent?.trim()).not.toBe('');
    }
    // The pointer targets inside an option stay out of the tab order: the input is the one tab stop.
    for (const el of listbox.querySelectorAll('a, button')) {
      if (el.closest('[role="option"]')) expect(el.getAttribute('tabindex')).toBe('-1');
    }
  });

  it('gives every choice a 44px tap target', () => {
    const listbox = container!.querySelector('[role="listbox"]')!;
    for (const el of listbox.querySelectorAll('[role="option"] a, [role="option"] button')) {
      expect(el.className, el.textContent ?? '').toMatch(/min-h-11|h-11|min-h-12|min-h-\[60px\]/);
    }
  });

  it('highlights the option the arrow keys are on', async () => {
    const field = container!.querySelector<HTMLInputElement>('[data-field="search"]')!;
    await act(async () => void field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })));
    const selected = container!.querySelectorAll('[role="option"][aria-selected="true"]');
    expect(selected).toHaveLength(1);
  });
});

describe('SearchOverlay result navigation', () => {
  it('does not pop the overlay history entry when a link is followed', async () => {
    // Recently-viewed renders links without needing the search API.
    const link = container!.querySelector('a');
    if (link) {
      await act(async () => link.dispatchEvent(new MouseEvent('click', { bubbles: true })));
      expect(back).not.toHaveBeenCalled();
      expect(close).toHaveBeenCalled();
    }
  });

  it('marks every link inside the overlay as replacing the pushed entry', () => {
    expect(linkProps.length).toBeGreaterThan(0);
    for (const p of linkProps) expect(p.replace).toBe(true);
    for (const el of Array.from(container!.querySelectorAll('a'))) {
      expect(el.getAttribute('data-replace')).toBe('true');
    }
  });

  it('replaces rather than pushes when Enter selects a suggestion', async () => {
    const input = container!.querySelector('[data-field="search"]') as HTMLInputElement;
    // Nothing is highlighted until the shopper arrows down.
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    });
    await act(async () => {
      input.dispatchEvent(
        Object.assign(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })),
      );
    });
    expect(routerPush).not.toHaveBeenCalled();
    expect(routerReplace).toHaveBeenCalled();
    expect(back).not.toHaveBeenCalled();
  });

  it('still consumes the pushed entry when the overlay is merely dismissed', async () => {
    const input = container!.querySelector('[data-field="search"]') as HTMLInputElement;
    await act(async () => {
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    });
    expect(back).toHaveBeenCalledTimes(1);
  });
});
