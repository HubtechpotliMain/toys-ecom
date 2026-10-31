// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { CookieConsentBanner } from './CookieConsentBanner';
import { OPEN_CONSENT_EVENT } from '@/lib/analytics/consent';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

type Runtime = { read: () => unknown; apply: ReturnType<typeof vi.fn> };
const w = window as unknown as { __kjConsent?: Runtime };

let container: HTMLDivElement;
let root: Root;

function mount() {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(<CookieConsentBanner />));
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{}')));
  localStorage.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete w.__kjConsent;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('CookieConsentBanner', () => {
  it('shows a compact, non-modal notice on a first visit, only after the page settles', () => {
    w.__kjConsent = { read: () => null, apply: vi.fn() };
    mount();
    expect(container.textContent).toBe('');

    act(() => vi.advanceTimersByTime(2500));
    const notice = container.querySelector('section[aria-label="Cookie notice"]');
    expect(notice).not.toBeNull();
    // Not a dialog, and layered below the sticky cart/checkout bars (z-sticky = 1100).
    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(notice!.className).toContain('z-40');
    expect([...notice!.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Settings',
      'Essential only',
      'Accept',
    ]);
  });

  it('never shows the notice once a choice is stored', () => {
    w.__kjConsent = { read: () => ({ analytics: false, marketing: false }), apply: vi.fn() };
    mount();
    act(() => vi.advanceTimersByTime(10_000));
    expect(container.textContent).toBe('');
  });

  it('opens the full panel from Settings and from the footer link', () => {
    w.__kjConsent = { read: () => null, apply: vi.fn() };
    mount();
    act(() => vi.advanceTimersByTime(2500));
    const settings = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Settings')!;
    act(() => settings.click());
    expect(container.querySelector('[role="dialog"][aria-label="Cookie consent"]')).not.toBeNull();

    act(() => root.unmount());
    w.__kjConsent = { read: () => ({ analytics: true, marketing: false }), apply: vi.fn() };
    root = createRoot(container);
    act(() => root.render(<CookieConsentBanner />));
    act(() => window.dispatchEvent(new Event(OPEN_CONSENT_EVENT)));
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
  });

  it('applies "Essential only" without granting analytics or marketing', async () => {
    const apply = vi.fn();
    w.__kjConsent = { read: () => null, apply };
    mount();
    act(() => vi.advanceTimersByTime(2500));
    const essential = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Essential only')!;
    await act(async () => {
      essential.click();
      await vi.runAllTimersAsync();
    });
    expect(apply).toHaveBeenCalledWith({ analytics: false, marketing: false });
    expect(JSON.parse(localStorage.getItem('kj_cookie_consent_v1')!)).toMatchObject({ analytics: false, marketing: false });
  });
});
