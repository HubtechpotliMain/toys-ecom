/**
 * @vitest-environment jsdom
 *
 * Covers the Sept 2026 "Upload succeeded but no asset URL was returned" report
 * from the client side: what the picker does with the upload response, and the
 * states it shows while an upload is in flight or has failed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const ASSET_ID = 'b2c3d4e5-0000-4000-8000-000000000002';
const PUBLIC_URL = 'https://cdn.test/uploads/toy.png';

const mediaApi = {
  list: vi.fn(),
  upload: vi.fn(),
  registerUsage: vi.fn(),
};

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/api');
  return { ...actual, mediaApi };
});

let MediaPicker: typeof import('./media-picker').MediaPicker;

beforeEach(async () => {
  vi.clearAllMocks();
  mediaApi.list.mockResolvedValue({ data: { items: [], total: 0, page: 1, limit: 48 } });
  mediaApi.registerUsage.mockResolvedValue({ data: null });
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
const onSelect = vi.fn();

async function mount() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <MediaPicker open onOpenChange={() => {}} onSelect={onSelect} />
      </QueryClientProvider>,
    );
  });
  await act(async () => { await Promise.resolve(); });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

/** The sheet renders in a portal, so query the whole document. */
const text = () => document.body.textContent ?? '';
const fileInput = () => document.querySelector<HTMLInputElement>('input[type="file"]')!;

function pickFile(name = 'toy.png') {
  const file = new File([new Uint8Array([1, 2, 3])], name, { type: 'image/png' });
  const input = fileInput();
  Object.defineProperty(input, 'files', { value: [file], configurable: true });
  return act(async () => {
    input.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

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

describe('upload response handling', () => {
  it('selects the asset when the API returns the canonical {id, url} shape', async () => {
    mediaApi.upload.mockResolvedValue({
      success: true,
      data: { id: ASSET_ID, url: PUBLIC_URL, filename: 'toy.png', altText: null },
    });
    await mount();
    await pickFile();

    await waitFor(() => {
      if (!onSelect.mock.calls.length) throw new Error('not selected');
    });
    expect(onSelect).toHaveBeenCalledWith(
      expect.objectContaining({ id: ASSET_ID, url: PUBLIC_URL }),
    );
    expect(text()).not.toContain('no asset URL');
  });

  it('refuses to report success when the response carries no url', async () => {
    // The exact pre-fix payload: the raw media_assets row, which has publicUrl
    // rather than url. The picker must not select an unusable asset.
    mediaApi.upload.mockResolvedValue({
      success: true,
      data: { id: ASSET_ID, publicUrl: PUBLIC_URL, filename: 'toy.png' },
    });
    await mount();
    await pickFile();

    await waitFor(() => {
      if (!document.querySelector('[role="alert"]')) throw new Error('no error shown');
    });
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('upload states', () => {
  it('shows an indeterminate status with the filename, and never a fake percentage', async () => {
    let release: (v: unknown) => void = () => {};
    mediaApi.upload.mockImplementationOnce(() => new Promise((res) => { release = res; }));
    await mount();
    await pickFile('educational-blocks.png');

    await waitFor(() => {
      if (!document.querySelector('[role="status"]')) throw new Error('no status');
    });
    const status = document.querySelector('[role="status"]')!;
    expect(status.textContent).toContain('educational-blocks.png');
    expect(status.getAttribute('aria-live')).toBe('polite');
    // The API reports no byte progress, so no number may be shown.
    expect(status.textContent).not.toMatch(/\d+\s*%/);
    // A spinner, not a progress bar with an invented value.
    expect(status.querySelector('.animate-spin')).not.toBeNull();

    await act(async () => {
      release({ success: true, data: { id: ASSET_ID, url: PUBLIC_URL, filename: 'x.png' } });
      await Promise.resolve();
    });
  });

  it('disables the file input while an upload is in flight', async () => {
    let release: (v: unknown) => void = () => {};
    mediaApi.upload.mockImplementationOnce(() => new Promise((res) => { release = res; }));
    await mount();
    await pickFile();

    await waitFor(() => {
      if (!fileInput().disabled) throw new Error('input still enabled');
    });
    expect(fileInput().disabled).toBe(true);

    await act(async () => {
      release({ success: true, data: { id: ASSET_ID, url: PUBLIC_URL, filename: 'x.png' } });
      await Promise.resolve();
    });
  });

  it('a failed upload offers Retry, which re-sends the same file', async () => {
    mediaApi.upload
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        success: true,
        data: { id: ASSET_ID, url: PUBLIC_URL, filename: 'toy.png', altText: null },
      });
    await mount();
    await pickFile('toy.png');

    await waitFor(() => {
      if (!document.querySelector('[role="alert"]')) throw new Error('no error yet');
    });
    expect(mediaApi.upload).toHaveBeenCalledTimes(1);

    const retry = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Retry',
    );
    expect(retry, 'a failed upload must offer Retry').toBeTruthy();

    await act(async () => {
      retry!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await waitFor(() => {
      if (!onSelect.mock.calls.length) throw new Error('retry did not succeed');
    });

    expect(mediaApi.upload).toHaveBeenCalledTimes(2);
    // The same file, not a re-pick.
    expect((mediaApi.upload.mock.calls[1]?.[0] as File).name).toBe('toy.png');
  });

  it('does not show a stale error once a retry succeeds', async () => {
    mediaApi.upload
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce({
        success: true,
        data: { id: ASSET_ID, url: PUBLIC_URL, filename: 'toy.png', altText: null },
      });
    await mount();
    await pickFile('toy.png');
    await waitFor(() => {
      if (!document.querySelector('[role="alert"]')) throw new Error('no error yet');
    });

    const retry = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Retry',
    )!;
    await act(async () => {
      retry.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    await waitFor(() => {
      if (document.querySelector('[role="alert"]')) throw new Error('error still shown');
    });
    expect(document.querySelector('[role="alert"]')).toBeNull();
  });
});
