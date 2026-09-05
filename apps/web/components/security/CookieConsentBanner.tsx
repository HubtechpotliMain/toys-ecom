'use client';

import { useEffect, useState, useTransition } from 'react';

const STORAGE_KEY = 'kj_cookie_consent_v1';
const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

type ConsentState = {
  essential: true;
  analytics: boolean;
  marketing: boolean;
  decidedAt: string;
};

function loadConsent(): ConsentState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as ConsentState) : null;
  } catch {
    return null;
  }
}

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
 * Cookie Consent Management Platform (CMP) — GDPR / DPDP ready.
 */
export function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!loadConsent()) setVisible(true);
  }, []);

  const persist = (analytics: boolean, marketing: boolean) => {
    const state: ConsentState = {
      essential: true,
      analytics,
      marketing,
      decidedAt: new Date().toISOString(),
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    const guestId =
      window.localStorage.getItem('guest_id') ??
      document.cookie.match(/guest_id=([^;]+)/)?.[1];

    startTransition(async () => {
      await postConsent('cookie_essential', true, guestId ?? undefined);
      await postConsent('cookie_analytics', analytics, guestId ?? undefined);
      await postConsent('cookie_marketing', marketing, guestId ?? undefined);
      setVisible(false);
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
            We use essential cookies to run the shop. Analytics and marketing cookies are optional
            and help us improve your experience (GDPR / DPDP).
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
