'use client';

import { useEffect, useState } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

export default function MagicLinkClient() {
  const params = useSearchParams();
  const router = useRouter();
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
        const res = await fetch(`${API_BASE}/auth/magic-link/verify`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ email, token }),
        });
        const json = await res.json();
        if (!res.ok || !json.success) {
          setStatus('error');
          setMessage(json?.error?.message ?? 'Magic link expired or invalid');
          return;
        }
        if (json.data?.tokens?.accessToken) {
          window.localStorage.setItem('access_token', json.data.tokens.accessToken);
        }
        setStatus('ok');
        setMessage('Signed in — redirecting…');
        setTimeout(() => router.replace('/account'), 800);
      } catch {
        setStatus('error');
        setMessage('Unable to verify magic link');
      }
    })();
  }, [params, router]);

  return (
    <main className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <h1 className="font-display text-2xl font-semibold text-stone-900">Magic link</h1>
      <p className={`mt-3 text-sm ${status === 'error' ? 'text-red-700' : 'text-stone-600'}`}>
        {message}
      </p>
    </main>
  );
}
