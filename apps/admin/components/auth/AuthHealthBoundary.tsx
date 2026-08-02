'use client';

import { useCallback, useEffect, useRef } from 'react';
import { getAdminAccessToken } from '@/lib/auth-store';
import { getJwtExpiryMs, isJwtExpired, msUntilSessionWarn } from '@/lib/auth/jwt-expiry';
import { refreshAdminAccessToken } from '@/lib/api-client';
import { sessionManager, useSessionManager } from '@/lib/session-manager';
import { SessionExpiredScreen } from './SessionExpiredScreen';
import { SessionExpiringBanner } from './SessionExpiringBanner';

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
  const warnTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const scheduleWarn = useCallback(() => {
    if (warnTimerRef.current) {
      clearTimeout(warnTimerRef.current);
      warnTimerRef.current = null;
    }
    if (sessionManager.isExpired()) return;

    const token = getAdminAccessToken();
    const expMs = getJwtExpiryMs(token);
    const untilWarn = msUntilSessionWarn(token);

    if (token && isJwtExpired(token)) {
      // Access JWT already past exp — try silent refresh before hard expiry.
      void refreshAdminAccessToken().then((refreshed) => {
        if (refreshed) {
          scheduleWarn();
          return;
        }
        sessionManager.forceExpired({ reason: 'jwt_expired' });
      });
      return;
    }

    if (untilWarn == null) return;

    if (untilWarn <= 0) {
      const secondsLeft =
        expMs != null ? Math.max(0, Math.ceil((expMs - Date.now()) / 1000)) : null;
      sessionManager.warnExpiring({ secondsLeft: secondsLeft ?? undefined, expMs });
      return;
    }

    warnTimerRef.current = setTimeout(() => {
      const t = getAdminAccessToken();
      const exp = getJwtExpiryMs(t);
      const secondsLeft = exp != null ? Math.max(0, Math.ceil((exp - Date.now()) / 1000)) : null;
      sessionManager.warnExpiring({ secondsLeft: secondsLeft ?? undefined, expMs: exp });
    }, untilWarn);
  }, []);

  const healthProbe = useCallback(() => {
    if (sessionManager.isExpired()) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;

    const token = getAdminAccessToken();
    if (!token || isJwtExpired(token)) {
      void refreshAdminAccessToken().then((refreshed) => {
        if (refreshed) {
          scheduleWarn();
          return;
        }
        sessionManager.forceExpired({ reason: 'focus_probe_failed' });
      });
      return;
    }
    scheduleWarn();
  }, [scheduleWarn]);

  useEffect(() => {
    scheduleWarn();
    const onVis = () => {
      if (document.visibilityState === 'visible') healthProbe();
    };
    const onFocus = () => healthProbe();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onFocus);
    return () => {
      if (warnTimerRef.current) clearTimeout(warnTimerRef.current);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onFocus);
    };
  }, [healthProbe, scheduleWarn]);

  // Re-schedule when token may have changed (extend / login)
  useEffect(() => {
    if (session.status === 'healthy' && session.extendPhase === 'idle') {
      scheduleWarn();
    }
  }, [session.status, session.extendPhase, session.revision, scheduleWarn]);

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
