'use client';

import { useCallback, useEffect, useRef } from 'react';
import { getAdminAccessToken } from '@/lib/auth-store';
import { getJwtExpiryMs, isJwtExpired } from '@/lib/auth/jwt-expiry';
import { refreshAdminAccessToken } from '@/lib/api-client';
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
const REFRESH_LEAD_MS = 3 * 60_000;

/** Never schedule a timer tighter than this; avoids a refresh storm on skew. */
const MIN_REFRESH_DELAY_MS = 5_000;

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
   * Keep the access token fresh ahead of time.
   *
   * Recursion is via the scheduled callback rather than a `useEffect`
   * dependency chain, so one timer is live at a time and each refresh schedules
   * the next from the NEW token's expiry.
   */
  const scheduleRefresh = useCallback(() => {
    clearTimer();
    if (sessionManager.isExpired()) return;

    const token = getAdminAccessToken();
    if (!token) return;

    const expMs = getJwtExpiryMs(token);
    if (expMs == null) return;

    const delay = Math.max(expMs - REFRESH_LEAD_MS - Date.now(), MIN_REFRESH_DELAY_MS);

    refreshTimerRef.current = setTimeout(() => {
      void refreshAdminAccessToken().then((refreshed) => {
        if (refreshed) {
          scheduleRefresh();
          return;
        }
        // The device session is genuinely gone: revoked, or past its 180-day
        // ceiling. This is the only path to the expired screen.
        sessionManager.forceExpired({ reason: 'refresh_failed' });
      });
    }, delay);
  }, []);

  /**
   * On focus or tab visibility, catch up on time the timer slept through —
   * a laptop that was closed for two hours wakes with a stale token.
   */
  const healthProbe = useCallback(() => {
    if (sessionManager.isExpired()) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    const token = getAdminAccessToken();
    if (!token || isJwtExpired(token)) {
      void refreshAdminAccessToken().then((refreshed) => {
        if (refreshed) {
          scheduleRefresh();
          return;
        }
        sessionManager.forceExpired({ reason: 'focus_probe_failed' });
      });
      return;
    }
    scheduleRefresh();
  }, [scheduleRefresh]);

  useEffect(() => {
    scheduleRefresh();
    const onVis = () => {
      if (document.visibilityState === 'visible') healthProbe();
    };
    const onFocus = () => healthProbe();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onFocus);
    return () => {
      clearTimer();
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onFocus);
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
