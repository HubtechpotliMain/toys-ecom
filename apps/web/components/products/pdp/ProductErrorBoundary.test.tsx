// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const refresh = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh }) }));
const reportClientError = vi.fn();
vi.mock('@/lib/performance', () => ({ reportClientError: (...a: unknown[]) => reportClientError(...a) }));

import ProductError from '@/app/(shop)/products/[slug]/error';

/**
 * A product page that fails because the API blinked should heal on its own:
 * the boundary retries the render twice behind a skeleton and only then shows
 * a message — and never loops.
 */

let container: HTMLDivElement | null = null;
let root: Root | null = null;

function mount(reset: () => void) {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => {
    root!.render(<ProductError error={Object.assign(new Error('API 429'), { digest: 'd1' })} reset={reset} />);
  });
}

function unmount() {
  act(() => root?.unmount());
  container?.remove();
  container = null;
  root = null;
}

beforeEach(() => {
  vi.useFakeTimers();
  sessionStorage.clear();
  refresh.mockClear();
  reportClientError.mockClear();
  vi.spyOn(console, 'error').mockImplementation(() => {});
  window.history.replaceState(null, '', '/products/a-toy');
});

afterEach(() => {
  unmount();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const text = () => container?.textContent ?? '';

describe('product page error boundary', () => {
  it('shows a skeleton, not an error, and retries the render', async () => {
    const reset = vi.fn();
    mount(reset);
    expect(text()).toContain('Loading this toy');
    expect(text()).not.toContain('taking a moment');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(800);
    });
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(reset).toHaveBeenCalledTimes(1);
    expect(reportClientError).not.toHaveBeenCalled();
  });

  it('gives up after two retries with a message, and reports it once', async () => {
    const reset = vi.fn();
    // Each failed retry re-mounts the boundary, as Next does.
    for (let i = 0; i < 2; i++) {
      mount(reset);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(2_500);
      });
      unmount();
    }
    expect(reset).toHaveBeenCalledTimes(2);
    mount(reset);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5_000);
    });
    expect(reset).toHaveBeenCalledTimes(2);
    expect(text()).toContain('taking a moment');
    expect(text()).toContain('Reference: d1');
    expect(reportClientError).toHaveBeenCalledTimes(1);
    expect(reportClientError.mock.calls[0]?.[0]).toMatchObject({ source: 'pdp-boundary', digest: 'd1' });
  });

  it('counts attempts per product and forgets them after a quiet minute', async () => {
    sessionStorage.setItem('kj:pdp-retry', JSON.stringify({ path: '/products/a-toy', count: 2, at: Date.now() - 61_000 }));
    const reset = vi.fn();
    mount(reset);
    expect(text()).toContain('Loading this toy');
    unmount();
    sessionStorage.setItem('kj:pdp-retry', JSON.stringify({ path: '/products/other-toy', count: 2, at: Date.now() }));
    mount(reset);
    expect(text()).toContain('Loading this toy');
  });
});
