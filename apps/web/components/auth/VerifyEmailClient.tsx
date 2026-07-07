'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { authApi } from '@/lib/api';

export function VerifyEmailClient() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token');
  const [status, setStatus] = useState<'loading' | 'success' | 'error'>('loading');

  useEffect(() => {
    if (!token) {
      setStatus('error');
      return;
    }
    authApi
      .verifyEmail(token)
      .then(() => setStatus('success'))
      .catch(() => setStatus('error'));
  }, [token]);

  return (
    <Card className="mx-auto w-full max-w-md">
      <CardHeader>
        <CardTitle>
          {status === 'loading' && 'Verifying email...'}
          {status === 'success' && 'Email verified'}
          {status === 'error' && 'Verification failed'}
        </CardTitle>
        <CardDescription>
          {status === 'success' && 'Your email has been verified. You can now sign in.'}
          {status === 'error' && 'This verification link is invalid or has expired.'}
        </CardDescription>
      </CardHeader>
      {status !== 'loading' && (
        <CardContent>
          <Link href="/login" className="text-sm text-primary hover:underline">
            Go to sign in
          </Link>
        </CardContent>
      )}
    </Card>
  );
}
