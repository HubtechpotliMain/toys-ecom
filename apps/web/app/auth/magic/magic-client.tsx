'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { verifyMagicLinkAction } from '@/app/actions/auth';
import { queryKeys } from '@/lib/query-keys';

export default function MagicLinkClient() {
  const params = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'verifying' | 'ok' | 'error'>('verifying');
  const [message, setMessage] = useState('Signing you in…');

  useEffect(() => {
    const token = params.get('token');
    const email = params.get('email');
    if (!token || !email) {
      setStatus('error');
      setMessage('Invalid magic link');
      return;
    }

    void (async () => {
      try {
        // Goes through a Server Action (not a direct client fetch to the API
        // origin) so the resulting tokens land as HttpOnly cookies on THIS
        // app's origin via setAuthTokens — a client-side fetch straight to
        // the API host would have its Set-Cookie response scoped to that
        // (different-port, different-origin) host, invisible to this app,
        // which is why this previously fell back to stashing the raw access
        // token in localStorage: readable by any injected script, never
        // refreshed, and never actually consulted by the real auth check
        // (useAuth/RequireAuth read the HttpOnly cookie via the API proxy),
        // so a magic-link sign-in silently failed to persist at all.
        const result = await verifyMagicLinkAction(email, token);
        if (!result.success) {
          setStatus('error');
          setMessage(result.error ?? 'Magic link expired or invalid');
          return;
        }
        // The `me` query cache predates this sign-in — without invalidating
        // it, RequireAuth on /account reads the stale logged-out result and
        // bounces straight back to /login (see RequireAuth.tsx).
        await queryClient.invalidateQueries({ queryKey: queryKeys.me });
        setStatus('ok');
        setMessage('Signed in — redirecting…');
        setTimeout(() => router.replace('/account'), 800);
      } catch {
        setStatus('error');
        setMessage('Unable to verify magic link');
      }
    })();
  }, [params, router, queryClient]);

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="font-display text-2xl font-semibold text-stone-900">Magic link</h1>
      <p className={`mt-3 text-sm ${status === 'error' ? 'text-red-700' : 'text-stone-600'}`}>
        {message}
      </p>
    </main>
  );
}
