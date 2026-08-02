'use client';

import { useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@repo/ui/utils';
import { getJwtExpiryMs } from '@/lib/auth/jwt-expiry';
import { getAdminAccessToken } from '@/lib/auth-store';
import { sessionManager, useSessionManager } from '@/lib/session-manager';

export function SessionExpiringBanner() {
  const session = useSessionManager();
  const [fading, setFading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const visible = session.status === 'expiring' || session.extendPhase === 'extended';
  const phase = session.extendPhase;

  useEffect(() => {
    if (phase !== 'extended') {
      setFading(false);
      return;
    }
    const fadeAt = setTimeout(() => setFading(true), 1_400);
    const hideAt = setTimeout(() => {
      setFading(false);
      // Banner already cleared to healthy by extendSession; ensure idle
      sessionManager.dismissWarn(getJwtExpiryMs(getAdminAccessToken()));
    }, 2_000);
    return () => {
      clearTimeout(fadeAt);
      clearTimeout(hideAt);
    };
  }, [phase]);

  if (!visible && phase !== 'refreshing') return null;
  if (session.status === 'expired') return null;

  const onStay = async () => {
    await sessionManager.extendSession();
  };

  const onSignOut = async (confirmed?: boolean) => {
    const result = await sessionManager.requestSignOut({ confirmed });
    if (result === 'needs_confirm') {
      setConfirmOpen(true);
    }
  };

  return (
    <>
      <div
        className={cn(
          'pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center p-3 transition-opacity duration-500',
          fading && 'opacity-0',
        )}
        data-testid="session-expiring-banner"
        role="status"
        aria-live="polite"
      >
        <div className="pointer-events-auto flex max-w-lg flex-col gap-2 rounded-lg border border-border bg-background px-4 py-3 shadow-lg sm:flex-row sm:items-center sm:gap-4">
          <div className="min-w-0 flex-1">
            {phase === 'extended' ? (
              <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                <Check className="h-4 w-4 text-emerald-600" aria-hidden />
                Session extended
              </p>
            ) : (
              <>
                <p className="text-sm font-medium text-foreground">Your session will expire soon.</p>
                <p className="text-xs text-muted-foreground">
                  Stay signed in to continue working without interruption.
                </p>
              </>
            )}
          </div>
          {phase !== 'extended' ? (
            <div className="flex shrink-0 items-center gap-2">
              <Button
                size="sm"
                onClick={() => void onStay()}
                disabled={phase === 'refreshing'}
                data-testid="session-stay-signed-in"
              >
                {phase === 'refreshing' ? (
                  <>
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                    Refreshing session...
                  </>
                ) : (
                  'Stay Signed In'
                )}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => void onSignOut()}
                disabled={phase === 'refreshing'}
                data-testid="session-banner-sign-out"
              >
                Sign out
              </Button>
              <button
                type="button"
                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                aria-label="Dismiss"
                onClick={() => sessionManager.dismissWarn(getJwtExpiryMs(getAdminAccessToken()))}
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {confirmOpen ? (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="sign-out-confirm-title"
        >
          <div className="w-full max-w-sm rounded-lg border border-border bg-background p-5 shadow-xl">
            <h2 id="sign-out-confirm-title" className="text-base font-semibold">
              Are you sure you want to sign out?
            </h2>
            <p className="mt-2 text-sm text-muted-foreground">You may have unsaved changes.</p>
            <div className="mt-4 flex justify-end gap-2">
              <Button size="sm" variant="ghost" onClick={() => setConfirmOpen(false)}>
                Cancel
              </Button>
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  setConfirmOpen(false);
                  void onSignOut(true);
                }}
              >
                Sign out
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
