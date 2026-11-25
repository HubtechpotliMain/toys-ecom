'use client';

import { useEffect, useState, useTransition } from 'react';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { OPEN_CONSENT_EVENT, readConsent, saveConsent } from '@/lib/analytics/consent';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

async function postConsent(type: string, granted: boolean, guestId?: string) {
  try {
    await fetch(`${API_BASE}/security/compliance/consent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(guestId ? { 'x-guest-id': guestId } : {}),
      },
      body: JSON.stringify({
        consentType: type,
        granted,
        guestId,
        source: 'storefront_cmp',
      }),
      credentials: 'include',
    });
  } catch {
    // non-blocking — local preference still stored
  }
}

/**
 * Where the notice sits above the fixed bottom chrome.
 *
 * Most routes: on top of the bottom nav (3.5rem). Product pages below md have
 * no nav — the purchase bar (≈4.25rem, z-sticky) sits at the very bottom —
 * so the notice moves up to clear it. It used to share the nav's offset on
 * product pages and slide UNDER the purchase bar: the text was cut off and
 * its buttons could not be tapped, so the notice could never be dismissed.
 */
const OFFSET_DEFAULT = 'bottom-[calc(3.5rem+env(safe-area-inset-bottom))] lg:bottom-0';
const OFFSET_PRODUCT =
  'bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-[calc(3.5rem+env(safe-area-inset-bottom))] lg:bottom-0';

/** How long after the page settles before the first-visit notice appears. */
const NOTICE_DELAY_MS = 2500;

type View = 'hidden' | 'notice' | 'panel';

/**
 * Cookie consent.
 *
 * The choice is enforced by the bootstrap in layout.tsx (lib/analytics/
 * consent-bootstrap.ts): nothing non-essential loads until a purpose is
 * granted here, so an undecided visitor is essential-only.
 *
 * First visit: a one-line notice, not a dialog. It never blocks scrolling or
 * tapping, sits below the cart/checkout bars (z-sticky) so it can never cover
 * a buy button, and appears only after the page has settled so it does not
 * compete with the first render. "Settings" opens the full panel, which is
 * also what the footer's "Cookie settings" link opens to change or withdraw a
 * choice at any time.
 */
export function CookieConsentBanner() {
  const [view, setView] = useState<View>('hidden');
  const [pending, startTransition] = useTransition();
  const pathname = usePathname();
  const offset = pathname?.startsWith('/products/') ? OFFSET_PRODUCT : OFFSET_DEFAULT;

  useEffect(() => {
    const open = () => setView('panel');
    window.addEventListener(OPEN_CONSENT_EVENT, open);

    let timer: number | undefined;
    if (readConsent() === null) {
      timer = window.setTimeout(() => {
        // Opening the panel from the footer in the meantime wins.
        setView((v) => (v === 'hidden' && readConsent() === null ? 'notice' : v));
      }, NOTICE_DELAY_MS);
    }
    return () => {
      window.removeEventListener(OPEN_CONSENT_EVENT, open);
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const persist = (analytics: boolean, marketing: boolean) => {
    const guestId =
      window.localStorage.getItem('guest_id') ??
      document.cookie.match(/guest_id=([^;]+)/)?.[1];

    // The server record is written before a withdrawal reloads the page.
    startTransition(async () => {
      await postConsent('cookie_essential', true, guestId ?? undefined);
      await postConsent('cookie_analytics', analytics, guestId ?? undefined);
      await postConsent('cookie_marketing', marketing, guestId ?? undefined);
      const { reloaded } = saveConsent({ analytics, marketing });
      if (!reloaded) setView('hidden');
    });
  };

  if (view === 'hidden') return null;

  if (view === 'notice') {
    return (
      <section
        aria-label="Cookie notice"
        className={cn(
          'fixed inset-x-0 z-40 border-t border-stone-200 bg-white/95 px-3 py-2 shadow-[0_-2px_10px_rgba(0,0,0,0.06)] backdrop-blur',
          offset,
        )}
      >
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
          <p className="text-xs text-stone-700 sm:text-sm">
            We use optional cookies for analytics and ads, only if you allow them.
          </p>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setView('panel')}
              className="min-h-[36px] rounded-md px-2.5 text-xs font-medium text-stone-700 underline-offset-2 hover:underline sm:text-sm"
            >
              Settings
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => persist(false, false)}
              className="min-h-[36px] rounded-md border border-stone-300 bg-white px-3 text-xs font-medium text-stone-800 hover:bg-stone-100 sm:text-sm"
            >
              Essential only
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => persist(true, true)}
              className="min-h-[36px] rounded-md bg-stone-900 px-3 text-xs font-medium text-white hover:bg-stone-800 sm:text-sm"
            >
              Accept
            </button>
          </div>
        </div>
      </section>
    );
  }

  return (
    // z-toast and a bottom offset on phones: the banner used to sit at z-100 /
    // bottom-0, underneath the sticky cart and checkout bars (z-sticky) and the
    // bottom nav, so on those pages its buttons could not be tapped at all.
    <div
      role="dialog"
      aria-label="Cookie consent"
      className={cn(
        'fixed inset-x-0 z-toast border-t border-stone-200 bg-stone-50/95 p-4 shadow-lg backdrop-blur sm:p-5',
        offset,
      )}
    >
      <div className="mx-auto flex max-w-5xl flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl">
          <h2 className="font-display text-lg font-semibold text-stone-900">Cookies & privacy</h2>
          <p className="mt-1 text-sm text-stone-600">
            We use essential cookies to run the shop. Analytics (Google Analytics, Microsoft
            Clarity) and marketing (Google Ads, Meta) cookies are optional and only load if you
            allow them. You can change this any time from &ldquo;Cookie settings&rdquo; in the footer.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={pending}
            onClick={() => persist(false, false)}
            className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100"
          >
            Essential only
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => persist(true, false)}
            className="rounded-md border border-stone-300 bg-white px-4 py-2 text-sm font-medium text-stone-800 hover:bg-stone-100"
          >
            Analytics
          </button>
          <button
            type="button"
            disabled={pending}
            onClick={() => persist(true, true)}
            className="rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-800"
          >
            Accept all
          </button>
        </div>
      </div>
    </div>
  );
}
