'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input } from '@repo/ui/input';
import { Button } from '@repo/ui/button';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@repo/ui/card';
import { sendOtpAction, verifyLoginOtpAction } from '@/app/actions/auth';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { cartApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';

const emailSchema = z.object({
  email: z.string().email('Please enter a valid email address'),
});

export function CheckoutAuthInline({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const router = useRouter();
  const queryClient = useQueryClient();

  const form = useForm({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: '' },
  });

  const onSubmitEmail = async (values: { email: string }) => {
    setLoading(true);
    setError('');
    const res = await sendOtpAction(values.email);
    setLoading(false);
    if (res.success) {
      setEmail(values.email);
      setStep('otp');
    } else {
      setError(res.error || 'Failed to send OTP');
    }
  };

  const handleVerify = async (code: string) => {
    setLoading(true);
    setError('');
    const res = await verifyLoginOtpAction(email, code);
    if (res.success && res.tokens) {
      const guestId = clientAuth.getGuestId();
      if (guestId) {
        // Safe trigger merge, backend owns authoritative outcome
        await cartApi.merge(guestId, (res.tokens as { accessToken: string }).accessToken).catch(() => {});
      }
      // `me` is the canonical client-side auth-state query (see useAuth) — router.refresh()
      // re-renders Server Components with the fresh cookie, but it does NOT touch this
      // client-side TanStack Query cache, which still holds the pre-login "logged out"
      // result. Must invalidate it before calling onAuthenticated(), or CheckoutShell can
      // briefly (or not-so-briefly) still see isAuthenticated === false right after a
      // successful verify.
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      router.refresh();
      onAuthenticated();
    } else {
      setError(res.error || 'Invalid OTP code');
      setLoading(false);
    }
  };

  return (
    <Card className="border-joy-200 shadow-sm">
      <CardHeader>
        <CardTitle>{step === 'email' ? 'Sign in to continue' : 'Verify your email'}</CardTitle>
        <CardDescription>
          {step === 'email'
            ? 'Enter your email to securely continue your purchase.'
            : `We sent a 6-digit code to ${email}`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {step === 'email' ? (
          <form onSubmit={form.handleSubmit(onSubmitEmail)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email address</Label>
              <Input id="email" type="email" placeholder="you@example.com" {...form.register('email')} />
              {form.formState.errors.email && (
                <p className="text-sm text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full bg-joy-700 hover:bg-joy-600" disabled={loading}>
              {loading ? 'Sending...' : 'Continue'}
            </Button>
          </form>
        ) : (
          <div className="space-y-6">
            <Input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="one-time-code"
              placeholder="123456"
              maxLength={6}
              disabled={loading}
              onChange={(e) => {
                if (e.target.value.length === 6) {
                  handleVerify(e.target.value);
                }
              }}
              className="text-center text-2xl tracking-widest"
            />
            {error && <p className="text-sm text-destructive text-center">{error}</p>}
            <div className="flex flex-col gap-2 text-center text-sm">
              <button
                type="button"
                className="text-joy-700 underline underline-offset-4"
                onClick={() => form.handleSubmit(onSubmitEmail)()}
                disabled={loading}
              >
                Resend code
              </button>
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setStep('email')}
                disabled={loading}
              >
                Change email
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
