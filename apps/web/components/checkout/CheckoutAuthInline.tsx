'use client';

import { useState, useEffect, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input } from '@repo/ui/input';
import { Button } from '@repo/ui/button';
import { Label } from '@repo/ui/label';
import { Lock } from 'lucide-react';
import { Section } from './CheckoutUI';
import { sendOtpAction, verifyLoginOtpAction, resendOtpAction } from '@/app/actions/auth';
import { useQueryClient } from '@tanstack/react-query';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';
import { OtpField } from '@/components/auth/OtpField';

const phoneSchema = z.object({
  phone: z.string().min(10, 'Please enter a valid mobile number'),
});

const RESEND_SECONDS = 30;

export function CheckoutAuthInline({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);
  const [otpResetSignal, setOtpResetSignal] = useState(0);
  const queryClient = useQueryClient();

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setTimeout(() => setResendCountdown((c) => c - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  const form = useForm({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phone: '' },
  });

  const onSubmitPhone = async (values: { phone: string }) => {
    setLoading(true);
    setError('');
    const res = await sendOtpAction(values.phone);
    setLoading(false);
    if (res.success) {
      setPhone(values.phone);
      setStep('otp');
      setResendCountdown(RESEND_SECONDS);
    } else {
      setError(res.error || 'Failed to send OTP');
    }
  };

  /**
   * Authentication, then — separately — cart adoption.
   *
   * Resolving `true` is what lets OtpField show its success state, so the UI can
   * never claim success the backend did not confirm, and can never hang: every
   * path through here settles the promise.
   *
   * Two things this deliberately does NOT do:
   *
   * 1. It does not call the cart merge. It used to `fetch('/api/cart/merge')`,
   *    which is not a route in this app (browser calls reach the API through
   *    `/api/proxy/*`), so it 404'd on every sign-in. The merge now has exactly
   *    one owner — the effect in `useAuth`, which fires once the `/me` query
   *    confirms the session. Auth and cart merge therefore sit on separate
   *    failure boundaries: a failed merge cannot fail a login.
   *
   * 2. It does not reload or navigate to pick up the new session. The server
   *    action sets the `kj_auth` hint cookie, but `useAuth` keeps that in React
   *    state read at mount, so nothing re-read it — `isAuthenticated` stayed
   *    false, CheckoutShell kept rendering this card, and only a refresh
   *    appeared to fix it. `notifyAuthChange()` broadcasts the change, every
   *    `useAuth` consumer re-reads the cookie, the `/me` query switches from
   *    disabled to enabled, and the session propagates in-place.
   */
  const handleVerify = useCallback(async (code: string): Promise<boolean> => {
    setError('');
    const res = await verifyLoginOtpAction(phone, code);

    if (!res.success) {
      setError(res.error || 'Invalid verification code');
      return false;
    }

    // Session cookies are set by the Server Action above; tell the client.
    clientAuth.notifyAuthChange();

    // Enable and settle the /me query so `isAuthenticated` is true — and the
    // merge trigger in useAuth has a userId — before we hand control back.
    await queryClient.invalidateQueries({ queryKey: queryKeys.me });
    await queryClient.refetchQueries({ queryKey: queryKeys.me, exact: true });

    onAuthenticated();
    return true;
  }, [phone, queryClient, onAuthenticated]);

  const handleResend = useCallback(async () => {
    if (resendCountdown > 0 || loading) return;
    setLoading(true);
    setError('');
    const res = await resendOtpAction(phone);
    setLoading(false);
    if (res.success) {
      setResendCountdown(RESEND_SECONDS);
      setOtpResetSignal((n) => n + 1);
    } else {
      setError(res.error || 'Failed to resend OTP');
    }
  }, [phone, resendCountdown, loading]);

  const backToPhone = () => {
    setStep('phone');
    setError('');
    setResendCountdown(0);
    setOtpResetSignal((n) => n + 1);
  };

  const displayPhone = phone.length >= 10
    ? `+91 ${phone.slice(-10).slice(0, 5)} ${phone.slice(-10).slice(5)}`
    : phone;


  return (
    <Section
      title={step === 'phone' ? 'Sign in to continue' : 'Verify your mobile'}
      hint={
        step === 'phone'
          ? 'Enter your mobile number to securely continue your purchase.'
          : `We sent a 6-digit code to ${displayPhone}`
      }
    >
      {step === 'phone' ? (
        <form onSubmit={form.handleSubmit(onSubmitPhone)} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="phone">Mobile number</Label>
            <div className="flex">
              <span className="flex items-center rounded-l-button border border-r-0 border-input bg-surface-mist px-3 text-[14px] font-medium text-surface-ink-muted">
                +91
              </span>
              <Input
                id="phone"
                type="tel"
                autoComplete="tel"
                placeholder="9876543210"
                {...form.register('phone')}
                className="rounded-l-none"
                inputMode="numeric"
                maxLength={10}
              />
            </div>
            {form.formState.errors.phone && (
              <p className="text-xs text-destructive">{form.formState.errors.phone.message}</p>
            )}
          </div>

          {error && (
            <p className="text-[14px] text-destructive" role="alert">
              {error}
            </p>
          )}

          <Button
            type="submit"
            className="h-12 w-full bg-spark-500 text-[15px] font-semibold text-surface-ink hover:bg-spark-600"
            disabled={loading}
          >
            {loading ? 'Sending…' : 'Continue'}
          </Button>

          {/* The same footnote the payment step ends on, so the two screens a
              shopper sees before paying make the same promise in the same words. */}
          <p className="flex items-start gap-1.5 text-[12px] leading-snug text-surface-ink-muted">
            <Lock className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>We use your number only to confirm this order and its delivery.</span>
          </p>
        </form>
      ) : (
        <div className="space-y-5">
          <OtpField
            onComplete={handleVerify}
            error={error || null}
            resetSignal={otpResetSignal}
            disabled={loading}
          />
          <div className="flex flex-col items-center gap-1 text-[14px]">
            {resendCountdown > 0 ? (
              <p className="flex min-h-[44px] items-center text-surface-ink-muted" aria-live="polite">
                Resend code in {Math.floor(resendCountdown / 60)}:
                {String(resendCountdown % 60).padStart(2, '0')}
              </p>
            ) : (
              <button
                type="button"
                className="inline-flex min-h-[44px] items-center rounded-button px-3 font-semibold text-joy-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 disabled:opacity-50"
                onClick={handleResend}
                disabled={loading}
              >
                Resend code
              </button>
            )}
            <button
              type="button"
              className="inline-flex min-h-[44px] items-center rounded-button px-3 text-surface-ink-muted transition-colors hover:text-surface-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 disabled:opacity-50"
              onClick={backToPhone}
              disabled={loading}
            >
              Change mobile number
            </button>
          </div>
        </div>
      )}
    </Section>
  );
}
