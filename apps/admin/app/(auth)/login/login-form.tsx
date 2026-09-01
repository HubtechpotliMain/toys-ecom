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
import { JunctionMascot, type MascotState } from '@repo/ui/patterns/junction-mascot';
import { AdminAuthBackground } from '@/components/auth/AdminAuthBackground';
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

  // Mascot state machine inputs. Purely presentational — the mascot never
  // gates, delays or reorders anything the sign-in form does.
  const [focusedField, setFocusedField] = useState<string | null>(null);
  const [signedIn, setSignedIn] = useState(false);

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
      setSignedIn(true);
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

  const mascotState: MascotState = signedIn
    ? 'success'
    : isSubmitting
      ? 'loading'
      : error
        ? 'error'
        : focusedField === 'password'
          ? 'typing'
          : focusedField
            ? 'focus'
            : 'idle';

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center justify-start overflow-hidden px-4 pb-10 pt-8 sm:justify-center sm:py-12">
      <AdminAuthBackground />

      <div className="relative w-full max-w-md">
        {/* MascotLayer — the same Guddu the storefront uses, so both sign-in
            screens read as one product. Sits above the card so the mobile
            reading order is brand -> mascot -> form. */}
        <JunctionMascot state={mascotState} className="mx-auto mb-[-18px] w-40 sm:w-48" />

        <Card className="relative w-full border-0 shadow-[0_18px_48px_-24px_rgba(17,24,39,0.35)]">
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
          {/* Focus is tracked on the form rather than per input: FormInput does
              not forward onFocus, and React surfaces focus/blur as bubbling
              focusin/focusout, so one pair of handlers covers every field. */}
          <form
            onSubmit={handleSubmit(onSubmit)}
            className="space-y-4"
            onFocus={(e) => setFocusedField((e.target as HTMLElement).getAttribute('name'))}
            onBlur={() => setFocusedField(null)}
          >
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
    </div>
  );
}

