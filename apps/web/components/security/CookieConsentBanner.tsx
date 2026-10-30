'use client';

import { useEffect, useState, useTransition } from 'react';
import { OPEN_CONSENT_EVENT, saveConsent } from '@/lib/analytics/consent';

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
 * Cookie consent banner.
 *
 * The choice is enforced by the bootstrap in layout.tsx (lib/analytics/
 * consent-bootstrap.ts): nothing non-essential loads until a purpose is
 * granted here. Re-opened from the footer's "Cookie settings" link so a choice
 * can be changed or withdrawn at any time.
 */
export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    // No first-visit prompt: a visitor who has not chosen is treated as
    // essential-only (the bootstrap loads nothing), and can opt in from the
    // footer's "Cookie settings" link, which fires OPEN_CONSENT_EVENT.
    const open = () => setVisible(true);
    window.addEventListener(OPEN_CONSENT_EVENT, open);
    return () => window.removeEventListener(OPEN_CONSENT_EVENT, open);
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
      if (!reloaded) setVisible(false);
    });
  };

  if (!visible) return null;

  return (
    // z-toast and a bottom offset on phones: the banner used to sit at z-100 /
    // bottom-0, underneath the sticky cart and checkout bars (z-sticky) and the
    // bottom nav, so on those pages its buttons could not be tapped at all.
    <div
      role="dialog"
      aria-label="Cookie consent"
      className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-toast border-t border-stone-200 bg-stone-50/95 p-4 shadow-lg backdrop-blur sm:p-5 lg:bottom-0"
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
