'use client';

import { useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { adminLoginSchema } from '@repo/types';
import type { z } from 'zod';
import { Loader2 } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { BrandLogo } from '@repo/ui/patterns/brand-logo';
import { FormInput } from '@/components/forms';
import { loginAdmin } from '@/lib/auth';
import { ApiError } from '@/lib/api-client';
import { sanitizeAdminRedirect } from '@/lib/auth/safe-redirect';
import { sessionManager } from '@/lib/session-manager';

type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const sessionExpired = searchParams.get('reason') === 'session_expired';

  const {
    control,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<AdminLoginInput>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (data: AdminLoginInput) => {
    setError(null);
    try {
      await loginAdmin(data.email, data.password);
      sessionManager.reset();
      const redirect = sanitizeAdminRedirect(
        searchParams.get('redirect') ?? sessionManager.getReturnTo(),
      );
      router.push(redirect);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof TypeError) {
        const detail = err.message || 'Failed to fetch';
        const isLocal =
          typeof window !== 'undefined' &&
          (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
        setError(
          isLocal
            ? `Cannot reach the API (${detail}). Start the backend on http://localhost:3001.`
            : `Cannot reach the API (${detail}). Usually a proxy Content-Encoding / truncated body issue, DNS failure, timeout, or Railway restart — not a missing Vercel API_URL.`,
        );
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Unable to sign in. Please check your credentials.');
      }
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden p-4">
      {/* Warm toy-store gradient */}
      <div
        className="absolute inset-0 -z-10"
        style={{
          background:
            'linear-gradient(135deg, #fff8e1 0%, #ffe0b2 30%, #fce4ec 65%, #e8eaf6 100%)',
        }}
      />
      {/* Floating toy decorations */}
      <div className="pointer-events-none absolute inset-0 -z-10 select-none overflow-hidden">
        {(
          [
            { e: '🧸', s: 52, x: 4,  y: 6,  d: 13, dl: 0   },
            { e: '🚂', s: 42, x: 90, y: 10, d: 16, dl: 2   },
            { e: '🎮', s: 38, x: 18, y: 72, d: 19, dl: 1   },
            { e: '🎲', s: 34, x: 78, y: 58, d: 14, dl: 3   },
            { e: '🪀', s: 40, x: 52, y: 88, d: 17, dl: 1.5 },
            { e: '🚀', s: 46, x: 94, y: 80, d: 12, dl: 2.5 },
            { e: '🎡', s: 54, x: 42, y: 4,  d: 24, dl: 0   },
            { e: '🧩', s: 30, x: 30, y: 52, d: 21, dl: 3.5 },
            { e: '🎠', s: 44, x: 82, y: 34, d: 11, dl: 1   },
            { e: '🪁', s: 36, x: 2,  y: 90, d: 20, dl: 5   },
          ] as const
        ).map(({ e, s, x, y, d, dl }) => (
          <span
            key={e}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: `${y}%`,
              fontSize: s,
              lineHeight: 1,
              opacity: 0.45,
              animation: `kj-adm-float ${d}s ease-in-out ${dl}s infinite alternate`,
              willChange: 'transform',
            }}
          >
            {e}
          </span>
        ))}
        <style>{`
          @keyframes kj-adm-float {
            0%   { transform: translateY(0px) rotate(-5deg) scale(1); }
            50%  { transform: translateY(-16px) rotate(4deg) scale(1.07); }
            100% { transform: translateY(6px) rotate(-2deg) scale(0.96); }
          }
        `}</style>
      </div>

      <Card className="w-full max-w-md shadow-2xl">
        <CardHeader className="text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <BrandLogo className="h-14 w-auto" />
          </div>
          <CardTitle className="text-2xl">Admin</CardTitle>
          <p className="text-sm text-muted-foreground">Sign in to manage your store</p>
        </CardHeader>
        <CardContent>
          {sessionExpired ? (
            <div
              className="mb-4 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950"
              data-testid="session-expired-login-banner"
            >
              Your session expired for security reasons. Sign in again to continue where you left off.
            </div>
          ) : null}
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <FormInput
              control={control}
              name="email"
              label="Email"
              type="email"
              placeholder="admin@toyecom.com"
              required
            />
            <FormInput
              control={control}
              name="password"
              label="Password"
              type="password"
              placeholder="••••••••"
              required
            />
            {error && (
              <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </div>
            )}
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                'Sign in'
              )}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

