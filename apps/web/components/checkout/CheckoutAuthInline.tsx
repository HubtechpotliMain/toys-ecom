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
import { useQueryClient } from '@tanstack/react-query';
import { clientAuth } from '@/lib/auth-client';
import { queryKeys } from '@/lib/query-keys';

const phoneSchema = z.object({
  phone: z.string().min(10, 'Please enter a valid mobile number'),
});

export function CheckoutAuthInline({ onAuthenticated }: { onAuthenticated: () => void }) {
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const queryClient = useQueryClient();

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
    } else {
      setError(res.error || 'Failed to send OTP');
    }
  };

  const handleVerify = async (code: string) => {
    setLoading(true);
    setError('');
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
      onAuthenticated();
    } else {
      setError(res.error || 'Invalid verification code');
      setLoading(false);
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
                onClick={() => onSubmitPhone({ phone })}
                disabled={loading}
              >
                Resend code
              </button>
              <button
                type="button"
                className="text-muted-foreground hover:text-foreground"
                onClick={() => setStep('phone')}
                disabled={loading}
              >
                Change mobile number
              </button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
