// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
Element.prototype.scrollIntoView = () => {};

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
const autocomplete = vi.fn(async (q: string) => ({
  data: { query: q, correctedQuery: null, didYouMean: null, queries: [], categories: [], brands: [], products: [], total: 0, engine: 'meilisearch', degraded: false },
}));
vi.mock('@/lib/api', () => ({
  searchApi: {
    autocomplete: (q: string) => autocomplete(q),
    trending: vi.fn(async () => ({ data: { trending: [] } })),
    event: vi.fn(async () => null),
  },
}));

import { HeaderSearchInline } from './HeaderSearchInline';
import { useSearchOverlay } from '@/stores/search-overlay-store';

let root: Root;
let container: HTMLDivElement;
beforeEach(() => {
  autocomplete.mockClear();
  useSearchOverlay.setState({ currentQuery: '' });
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const input = () => container.querySelector('input') as HTMLInputElement;

describe('HeaderSearchInline on a results page', () => {
  it('shows the current results query in the field', async () => {
    await act(async () => root.render(<HeaderSearchInline />));
    await act(async () => useSearchOverlay.getState().setCurrentQuery('gaadi'));
    expect(input().value).toBe('gaadi');
  });

  it('adopts it as the real query (with suggestions) on focus', async () => {
    vi.useFakeTimers();
    await act(async () => root.render(<HeaderSearchInline />));
    await act(async () => useSearchOverlay.getState().setCurrentQuery('gaadi'));
    await act(async () => input().dispatchEvent(new FocusEvent('focus')));
    await act(async () => input().focus());
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    vi.useRealTimers();
    expect(input().value).toBe('gaadi');
    expect(autocomplete).toHaveBeenCalledWith('gaadi');
  });

  it('clearing with ✕ empties the field instead of restoring the results query', async () => {
    await act(async () => root.render(<HeaderSearchInline />));
    await act(async () => useSearchOverlay.getState().setCurrentQuery('gaadi'));
    const clear = container.querySelector('button[aria-label="Clear search"]') as HTMLButtonElement;
    await act(async () => clear.click());
    expect(input().value).toBe('');
  });

  it('shows nothing when not on a results page', async () => {
    await act(async () => root.render(<HeaderSearchInline />));
    expect(input().value).toBe('');
  });
});
