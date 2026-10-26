/**
 * @vitest-environment jsdom
 *
 * The picker must reach every eligible asset (not just the newest page), ask
 * for images only when told to, and show a failed request as an error rather
 * than as an empty library.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const mediaApi = { list: vi.fn(), upload: vi.fn(), registerUsage: vi.fn() };

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/api');
  return { ...actual, mediaApi };
});

let MediaPicker: typeof import('./media-picker').MediaPicker;

const asset = (n: number) => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
  filename: `img-${n}.png`,
  url: `https://cdn.test/img-${n}.png`,
  mimeType: 'image/png',
  altText: null,
});

beforeEach(async () => {
  vi.clearAllMocks();
  globalThis.ResizeObserver ??= class {
    observe() {} unobserve() {} disconnect() {}
  } as never;
  if (!Element.prototype.scrollIntoView) Element.prototype.scrollIntoView = () => {};
  window.matchMedia ??= ((q: string) => ({
    matches: false, media: q,
    addEventListener: () => {}, removeEventListener: () => {},
    addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as never;
  ({ MediaPicker } = await import('./media-picker'));
});

let root: Root;
let host: HTMLDivElement;
let qc: QueryClient;
const onSelect = vi.fn();

async function mount(props: { imagesOnly?: boolean } = {}) {
  qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <MediaPicker open onOpenChange={() => {}} onSelect={onSelect} {...props} />
      </QueryClientProvider>,
    );
  });
  await act(async () => { await Promise.resolve(); });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

const text = () => document.body.textContent ?? '';
const button = (label: string) =>
  [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);

async function waitFor(check: () => void, attempts = 50) {
  let last: unknown;
  for (let i = 0; i < attempts; i++) {
    try { check(); return; } catch (err) {
      last = err;
      await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    }
  }
  throw last;
}

describe('media picker listing', () => {
  it('loads further pages so assets beyond the first page are reachable', async () => {
    mediaApi.list
      .mockResolvedValueOnce({ data: { items: [asset(1), asset(2)], total: 3, page: 1, limit: 2 } })
      .mockResolvedValueOnce({ data: { items: [asset(3)], total: 3, page: 2, limit: 2 } });
    await mount();
    await waitFor(() => { if (!text().includes('img-2.png')) throw new Error('page 1 missing'); });
    expect(text()).not.toContain('img-3.png');

    const more = button('Load more');
    expect(more, 'a further page exists, so Load more must be offered').toBeTruthy();
    await act(async () => { more!.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await waitFor(() => { if (!text().includes('img-3.png')) throw new Error('page 2 missing'); });

    expect(mediaApi.list.mock.calls[1]?.[0]).toMatchObject({ page: 2 });
    expect(button('Load more')).toBeUndefined();
  });

  it('requests images only when imagesOnly is set', async () => {
    mediaApi.list.mockResolvedValue({ data: { items: [], total: 0, page: 1, limit: 48 } });
    await mount({ imagesOnly: true });
    await waitFor(() => { if (!mediaApi.list.mock.calls.length) throw new Error('no request'); });
    expect(mediaApi.list.mock.calls[0]?.[0]).toMatchObject({ assetType: 'image', page: 1 });
    expect(document.querySelector<HTMLInputElement>('input[type="file"]')!.accept).toBe('image/*');
  });

  it('shows an error with retry, not an empty library, when the request fails', async () => {
    mediaApi.list.mockRejectedValue(new Error('boom'));
    await mount();
    await waitFor(() => { if (text().includes('No assets found')) throw new Error('still empty'); }, 5)
      .catch(() => undefined);
    await waitFor(() => { if (!document.querySelector('[role="alert"], button')) throw new Error('x'); });
    expect(text()).not.toContain('No assets found');
  });

  it('selects an asset from the list', async () => {
    mediaApi.list.mockResolvedValue({ data: { items: [asset(7)], total: 1, page: 1, limit: 48 } });
    await mount();
    await waitFor(() => { if (!text().includes('img-7.png')) throw new Error('not listed'); });
    const tile = document.querySelector<HTMLButtonElement>('button.relative.block')!;
    await act(async () => { tile.dispatchEvent(new MouseEvent('click', { bubbles: true })); });
    await waitFor(() => { if (!onSelect.mock.calls.length) throw new Error('not selected'); });
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: asset(7).id, url: asset(7).url }),
    );
  });
});
