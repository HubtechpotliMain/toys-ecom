/**
 * @vitest-environment jsdom
 *
 * Root cause of the "uploaded image can't be used in the banner" report: the
 * form read `publicUrl` from the upload response (which carries `url`) and
 * offered no way to pick an existing library asset. These tests pin the
 * replacement: choose via the shared picker, and URL + asset id are saved together.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { BannerSlotDto } from '@repo/types';

(globalThis as unknown as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

const ASSET = {
  id: '11111111-1111-4111-8111-111111111111',
  filename: 'new-banner.png',
  url: 'https://cdn.test/uploads/new-banner.png',
  mimeType: 'image/png',
  altText: null,
};

const mediaApi = {
  list: vi.fn(),
  upload: vi.fn(),
  registerUsage: vi.fn(),
};

vi.mock('@/lib/api', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('@/lib/api');
  return { ...actual, mediaApi };
});

let BannerSlotForm: typeof import('./banner-slot-form').BannerSlotForm;
let formItemToPayload: typeof import('./banner-slot-form').formItemToPayload;

const slotWithItem = (over: Record<string, unknown> = {}): BannerSlotDto =>
  ({
    id: 's1', name: 'Home hero', position: 'hero', customPosition: null, layout: 'single',
    priority: 0, sortOrder: 0, status: 'active', enableTrainSync: false, delayAfterTrainMs: 0,
    sliderSettings: {}, deviceVisibility: {}, displayRules: {},
    items: [{
      id: 'i1', slotId: 's1', title: 'Keep me', subtitle: null, description: null, badge: null,
      offerTag: null, discountLabel: null,
      desktopImageUrl: 'https://cdn.test/old.png', tabletImageUrl: null, mobileImageUrl: null,
      desktopAssetId: null, tabletAssetId: null, mobileAssetId: null,
      button1Text: null, button1Link: null, button2Text: null, button2Link: null,
      linkType: 'custom', linkUrl: null, openInNewTab: false, textColor: null, overlayColor: null,
      overlayOpacity: 0, textAlign: 'center', verticalAlign: 'center', ctaStyle: 'primary',
      animation: 'fade', status: 'active', startsAt: null, endsAt: null, sortOrder: 0,
      ...over,
    }],
  }) as unknown as BannerSlotDto;

beforeEach(async () => {
  vi.clearAllMocks();
  mediaApi.list.mockResolvedValue({ data: { items: [ASSET], total: 1, page: 1, limit: 48 } });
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
  ({ BannerSlotForm, formItemToPayload } = await import('./banner-slot-form'));
  // The first import transforms the whole form tree (dnd-kit, zod, picker).
}, 60_000);

let root: Root;
let host: HTMLDivElement;
const onSubmit = vi.fn();

async function mount(slot: BannerSlotDto) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(
      <QueryClientProvider client={qc}>
        <BannerSlotForm defaultSlot={slot} submitLabel="Save changes" onSubmit={onSubmit} />
      </QueryClientProvider>,
    );
  });
  await act(async () => { await Promise.resolve(); });
}

afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
});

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

const click = (el: Element) =>
  act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true })); });

describe('banner image selection', () => {
  it('offers a library asset in the picker and saves its url and asset id together', async () => {
    await mount(slotWithItem());

    const change = [...document.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'Change image',
    );
    expect(change, 'the desktop image must be changeable from the library').toBeTruthy();
    await click(change!);

    await waitFor(() => {
      if (!document.body.textContent?.includes('new-banner.png')) throw new Error('not listed');
    });
    // images only, so videos/docs can't be attached to a banner
    expect(mediaApi.list.mock.calls[0]?.[0]).toMatchObject({ assetType: 'image' });

    await click(document.querySelector<HTMLButtonElement>('button.relative.block')!);

    await act(async () => {
      document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await waitFor(() => { if (!onSubmit.mock.calls.length) throw new Error('not submitted'); });

    const item = onSubmit.mock.calls[0]![0].items[0];
    expect(item.desktopImageUrl).toBe(ASSET.url);
    expect(item.desktopAssetId).toBe(ASSET.id);
    // unrelated fields on the item are preserved
    expect(item.title).toBe('Keep me');
  });

  it('sends the asset id in the item payload and leaves unset variants null', () => {
    const payload = formItemToPayload(
      {
        desktopImageUrl: ASSET.url, desktopAssetId: ASSET.id,
        tabletImageUrl: '', tabletAssetId: '', mobileImageUrl: '', mobileAssetId: '',
        linkType: 'custom', openInNewTab: false, textAlign: 'center', verticalAlign: 'center',
        ctaStyle: 'primary', animation: 'fade', status: 'active', sortOrder: 0,
      } as never,
      0,
    );
    expect(payload.desktopAssetId).toBe(ASSET.id);
    expect(payload.tabletAssetId).toBeNull();
    expect(payload.mobileImageUrl).toBeNull();
  });

  it('shows a visible error instead of silently doing nothing when no image is set', async () => {
    await mount(slotWithItem({ desktopImageUrl: '' }));
    await act(async () => {
      document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    await waitFor(() => {
      if (!document.body.textContent?.includes('Desktop image required')) throw new Error('no message');
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
