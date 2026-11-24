'use client';

import { useCallback, useEffect, useRef } from 'react';
import { getAdminAccessToken } from '@/lib/auth-store';
import { getJwtExpiryMs } from '@/lib/auth/jwt-expiry';
import {
  MIN_TOKEN_VALIDITY_MS,
  acquireAccessToken,
  connectSessionChannel,
  refreshSession,
  type RefreshResult,
} from '@/lib/auth/session-refresh';
import { sessionManager, useSessionManager } from '@/lib/session-manager';
import { SessionExpiredScreen } from './SessionExpiredScreen';
import { SessionExpiringBanner } from './SessionExpiringBanner';

/**
 * Refresh this far before the access token expires.
 *
 * The token lives 15 minutes; the device session lives up to 180 days. So an
 * expiring access token is a NON-EVENT — it is renewed silently and the admin
 * never sees it. This component used to warn the user 60 seconds before token
 * expiry, which under the old 8-hour token meant a once-a-shift banner but
 * under a 15-minute token would mean a "your session is expiring" interruption
 * every fourteen minutes. Warning is now reserved for a refresh that actually
 * FAILS, which is the only case where the admin really is about to lose access.
 */
const REFRESH_LEAD_MS = 2 * 60_000;

/** Never schedule a timer tighter than this; avoids a refresh storm on skew. */
const MIN_REFRESH_DELAY_MS = 5_000;

/** How soon to try again after a refresh that could not reach the server. */
const UNAVAILABLE_RETRY_MS = 15_000;

function SessionToast() {
  const { toastMessage } = useSessionManager();
  if (!toastMessage) return null;
  return (
    <div
      className="fixed bottom-4 left-1/2 z-[80] max-w-sm -translate-x-1/2 rounded-lg border border-border bg-background px-4 py-3 text-sm shadow-lg"
      role="status"
      aria-live="polite"
      data-testid="session-expired-toast"
    >
      {toastMessage}
    </div>
  );
}

export function AuthHealthBoundary({ children }: { children: React.ReactNode }) {
  const session = useSessionManager();
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = () => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }
  };

  /**
   * What to do with the result of a renewal.
   *
   * Only `rejected` — the server itself said the session is over — reaches
   * the expired screen. `unavailable` means the server could not be reached:
   * the session is intact, so it is retried quietly. A laptop waking before
   * its network, a Wi-Fi blip and an API restart all land here, and none of
   * them is a reason to make anyone sign in again.
   */
  const settle = useCallback((result: RefreshResult, reason: string, rearm: () => void) => {
    if (result.status === 'rejected') {
      sessionManager.forceExpired({ reason });
      return;
    }
    if (result.status === 'unavailable') {
      clearTimer();
      refreshTimerRef.current = setTimeout(rearm, UNAVAILABLE_RETRY_MS);
      return;
    }
    rearm();
  }, []);

  /**
   * Keep the access token fresh ahead of time.
   *
   * Recursion is via the scheduled callback rather than a `useEffect`
   * dependency chain, so one timer is live at a time and each refresh schedules
   * the next from the NEW token's expiry.
   */
  const scheduleRefresh = useCallback(() => {
    clearTimer();
    if (sessionManager.isExpired()) return;

    const expMs = getJwtExpiryMs(getAdminAccessToken());
    // No token in memory (a reload, a new tab): restore it from the session
    // cookie now rather than waiting for the first request to need it.
    const delay =
      expMs == null ? 0 : Math.max(expMs - REFRESH_LEAD_MS - Date.now(), MIN_REFRESH_DELAY_MS);

    refreshTimerRef.current = setTimeout(() => {
      // Another tab may already have renewed and shared its token.
      const current = getJwtExpiryMs(getAdminAccessToken());
      if (current != null && current - Date.now() > REFRESH_LEAD_MS + MIN_REFRESH_DELAY_MS) {
        scheduleRefresh();
        return;
      }
      void refreshSession().then((result) => settle(result, 'refresh_rejected', scheduleRefresh));
    }, delay);
  }, [settle]);

  /**
   * On focus, tab visibility or the network returning, catch up on time the
   * timer slept through — a laptop that was closed for two hours wakes with a
   * stale token.
   */
  const healthProbe = useCallback(() => {
    if (sessionManager.isExpired()) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    void acquireAccessToken(MIN_TOKEN_VALIDITY_MS).then((result) =>
      settle(result, 'focus_probe_rejected', scheduleRefresh),
    );
  }, [scheduleRefresh, settle]);

  useEffect(() => {
    // Signing out in one tab signs this one out too, instead of leaving it
    // showing one admin's data while the cookie belongs to nobody (or to the
    // next person to sign in).
    connectSessionChannel(() => sessionManager.forceExpired({ reason: 'signed_out_elsewhere', toast: false }));
    scheduleRefresh();
    const onVis = () => {
      if (document.visibilityState === 'visible') healthProbe();
    };
    const onFocus = () => healthProbe();
    const onOnline = () => healthProbe();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onFocus);
    window.addEventListener('online', onOnline);
    return () => {
      clearTimer();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('online', onOnline);
    };
  }, [healthProbe, scheduleRefresh]);

  // Re-arm after a sign-in or a manual extend swapped the token.
  useEffect(() => {
    if (session.status === 'healthy' && session.extendPhase === 'idle') {
      scheduleRefresh();
    }
  }, [session.status, session.extendPhase, session.revision, scheduleRefresh]);

  if (session.status === 'expired') {
    return (
      <>
        <SessionExpiredScreen />
        <SessionToast />
      </>
    );
  }

  return (
    <>
      <SessionExpiringBanner />
      <SessionToast />
      {children}
    </>
  );
}
