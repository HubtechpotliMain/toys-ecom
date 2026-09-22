'use client';

import { useState, useEffect, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Input } from '@repo/ui/input';
import { Button } from '@repo/ui/button';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@repo/ui/card';
import { sendOtpAction, verifyLoginOtpAction, resendOtpAction } from '@/app/actions/auth';
import { useQueryClient } from '@tanstack/react-query';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';

interface OtpStepProps {
  phone: string;
  onVerify: (code: string) => Promise<void>;
  onResend: () => Promise<void>;
  resendDisabled: boolean;
  resendCountdown: number;
  loading: boolean;
  error: string;
  requestId: string;
}

function OtpStep({ phone, onVerify, onResend, resendDisabled, resendCountdown, loading, error, requestId }: OtpStepProps) {
  const [code, setCode] = useState('');
  const [verifying, setVerifying] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    if (code.length === 6 && !verifying) {
      setVerifying(true);
      onVerify(code).catch(() => setVerifying(false));
    }
  }, [code, verifying, onVerify]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, '').slice(0, 6);
    setCode(val);
  };

  return (
    <div className="space-y-6">
      <div>
        <Input
          ref={inputRef}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          autoComplete="one-time-code"
          placeholder="123456"
          value={code}
          onChange={handleChange}
          maxLength={6}
          disabled={loading || verifying}
          className="text-center text-2xl tracking-widest"
        />
        {verifying && (
          <p className="text-sm text-muted-foreground text-center mt-2">Verifying...</p>
        )}
      </div>
      {error && <p className="text-sm text-destructive text-center">{error}</p>}
      <div className="flex flex-col gap-2 text-center text-sm">
        {resendCountdown > 0 ? (
          <p className="text-muted-foreground">
            Resend code in {Math.floor(resendCountdown / 60)}:{String(resendCountdown % 60).padStart(2, '0')}
          </p>
        ) : (
          <button
            type="button"
            className="text-joy-700 underline underline-offset-4"
            onClick={onResend}
            disabled={resendDisabled || loading}
          >
            Resend code
          </button>
        )}
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground"
          onClick={() => setCode('')}
          disabled={loading || verifying}
        >
          Change mobile number
        </button>
      </div>
    </div>
  );
}

const phoneSchema = z.object({
  phone: z.string().min(10, 'Please enter a valid mobile number'),
});

export function CheckoutAuthInline({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [resendCountdown, setResendCountdown] = useState(0);
  const [requestId, setRequestId] = useState('');
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (resendCountdown > 0) {
      timer = setTimeout(() => setResendCountdown(resendCountdown - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCountdown]);

  const form = useForm({
    resolver: zodResolver(phoneSchema),
    defaultValues: { phone: '' },
  });

  const onSubmitPhone = async (values: { phone: string }) => {
    setLoading(true);
    setError('');
    setResendCountdown(30);
    const res = await sendOtpAction(values.phone);
    setLoading(false);
    if (res.success) {
      setPhone(values.phone);
      setRequestId(res.requestId ?? '');
      setStep('otp');
    } else {
      setError(res.error || 'Failed to send OTP');
      setResendCountdown(0);
    }
  };

  const handleVerify = async (code: string) => {
    setLoading(true);
    setError('');
    setResendCountdown(0);
    const res = await verifyLoginOtpAction(phone, code);
    if (res.success && res.tokens) {
      const guestId = clientAuth.getGuestId();
      if (guestId) {
        // Merge guest cart with authenticated cart
        await fetch('/api/cart/merge', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${(res.tokens as { accessToken: string }).accessToken}`,
          },
          body: JSON.stringify({ guestId }),
        }).catch(() => {});
      }
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
      setLoading(false);
      onAuthenticated();
    } else {
      setLoading(false);
      setError(res.error || 'Invalid verification code');
    }
  };

  const displayPhone = phone.length >= 10
    ? `+91 ${phone.slice(-10).slice(0, 5)} ${phone.slice(-10).slice(5)}`
    : phone;

  return (
    <Card className="border-joy-200 shadow-sm">
      <CardHeader>
        <CardTitle>{step === 'phone' ? 'Sign in to continue' : 'Verify your mobile'}</CardTitle>
        <CardDescription>
          {step === 'phone'
            ? 'Enter your mobile number to securely continue your purchase.'
            : `We sent a 6-digit code to ${displayPhone}`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {step === 'phone' ? (
          <form onSubmit={form.handleSubmit(onSubmitPhone)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="phone">Mobile Number</Label>
              <div className="flex gap-2">
                <span className="flex items-center px-3 rounded-l-md border border-r-0 border-input bg-muted text-muted-foreground text-sm">
                  +91
                </span>
                <Input
                  id="phone"
                  type="tel"
                  placeholder="9876543210"
                  {...form.register('phone')}
                  className="rounded-l-none"
                  inputMode="numeric"
                  maxLength={10}
                />
              </div>
              {form.formState.errors.phone && (
                <p className="text-sm text-destructive">{form.formState.errors.phone.message}</p>
              )}
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full bg-spark-500 hover:bg-spark-600" disabled={loading}>
              {loading ? 'Sending...' : 'Continue'}
            </Button>
          </form>
        ) : (
          <OtpStep
            phone={phone}
            onVerify={handleVerify}
            onResend={async () => {
              const res = await resendOtpAction(phone);
              if (res.success) {
                setResendCountdown(30);
                setError('');
              } else {
                setError(res.error || 'Failed to resend OTP');
              }
            }}
            resendDisabled={resendCountdown > 0}
            resendCountdown={resendCountdown}
            loading={loading}
            error={error}
            requestId={requestId}
          />
        )}
      </CardContent>
    </Card>
  );
}
