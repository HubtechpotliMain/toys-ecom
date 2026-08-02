'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { sanitizeAdminRedirect } from '@/lib/auth/safe-redirect';
import { useSessionManager } from '@/lib/session-manager';

const COUNTDOWN_SEC = 8;

export function SessionExpiredScreen() {
  const router = useRouter();
  const session = useSessionManager();
  const [seconds, setSeconds] = useState(COUNTDOWN_SEC);
  const [paused, setPaused] = useState(false);

  const returnTo = sanitizeAdminRedirect(session.returnTo);
  const signInHref = `/login?redirect=${encodeURIComponent(returnTo)}&reason=session_expired`;

  useEffect(() => {
    if (paused) return;
    if (seconds <= 0) {
      router.replace(signInHref);
      return;
    }
    const t = setTimeout(() => setSeconds((s) => s - 1), 1_000);
    return () => clearTimeout(t);
  }, [seconds, paused, router, signInHref]);

  return (
    <div
      className="flex min-h-screen items-center justify-center bg-muted/40 p-4"
      data-testid="session-expired-screen"
      onMouseMove={() => setPaused(true)}
      onKeyDown={() => setPaused(true)}
      onClick={() => setPaused(true)}
    >
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <BrandLogo className="h-14 w-auto" />
          </div>
          <CardTitle className="text-2xl">Session Expired</CardTitle>
          <p className="text-sm text-muted-foreground">
            Your session has expired for security reasons. Please sign in again to continue.
          </p>
        </CardHeader>
        <CardContent className="space-y-4">
          <Button className="w-full" onClick={() => router.replace(signInHref)} data-testid="session-expired-sign-in">
            Sign In
          </Button>
          <p className="text-center text-xs text-muted-foreground">
            {paused
              ? 'Redirect cancelled — click Sign In when ready.'
              : (
                  <>
                    Redirecting in {seconds}s…
                    <button
                      type="button"
                      className="ml-1 underline"
                      onClick={() => setPaused(true)}
                    >
                      Cancel
                    </button>
                  </>
                )}
          </p>
          {!paused && seconds <= 1 ? (
            <p className="flex items-center justify-center gap-2 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" />
              Opening sign in…
            </p>
          ) : null}
        </CardContent>
      </Card>
    </div>
  );
}
