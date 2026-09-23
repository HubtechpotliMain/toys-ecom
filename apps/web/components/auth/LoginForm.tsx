'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { BrandLogoLink } from '@/components/common/BrandLogoLink';
import { JunctionMascot, type MascotState } from '@repo/ui/patterns/junction-mascot';
import { mergeCommerceOnLogin } from '@/lib/commerce-merge';
import { queryKeys } from '@/lib/query-keys';
import { useQueryClient } from '@tanstack/react-query';
import { sendOtpAction, verifyLoginOtpAction } from '@/app/actions/auth';
import { clientAuth } from '@/lib/auth-client';

const phoneSchema = z.object({
  phone: z.string().min(10, 'Please enter a valid mobile number'),
});

const otpSchema = z.object({ code: z.string().length(6, 'OTP must be 6 digits') });

type PhoneInput = z.infer<typeof phoneSchema>;
type OtpInput = z.infer<typeof otpSchema>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const rawRedirect = searchParams.get('redirect') ?? '/account';
  const redirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/account';

  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const [focused, setFocused] = useState(false);
  const [phoneDraft, setPhoneDraft] = useState('');
  const [celebrating, setCelebrating] = useState(false);

  const phoneSubmitLock = useRef(false);
  const otpSubmitLock = useRef(false);

  const {
    register: registerPhone,
    handleSubmit: handlePhoneSubmit,
    formState: { errors: phoneErrors, isSubmitting: isPhoneSubmitting },
  } = useForm<PhoneInput>({ resolver: zodResolver(phoneSchema) });

  const {
    register: registerOtp,
    handleSubmit: handleOtpSubmit,
    formState: { errors: otpErrors, isSubmitting: isOtpSubmitting },
  } = useForm<OtpInput>({ resolver: zodResolver(otpSchema) });

  const phoneField = registerPhone('phone');

  const onPhoneSubmit = async (data: PhoneInput) => {
    if (phoneSubmitLock.current) return;
    phoneSubmitLock.current = true;
    setError(null);
    setPhone(data.phone);
    try {
      const res = await sendOtpAction(data.phone);
      if (res.success) {
        setStep('otp');
        setCooldown(30);
        const timer = setInterval(() => {
          setCooldown((c) => {
            if (c <= 1) clearInterval(timer);
            return c - 1;
          });
        }, 1000);
      } else {
        setError(res.error || 'Failed to send OTP. Please try again.');
      }
    } finally {
      phoneSubmitLock.current = false;
    }
  };

  const onOtpSubmit = async (data: OtpInput) => {
    if (otpSubmitLock.current) return;
    otpSubmitLock.current = true;
    setError(null);
    try {
      await onOtpSubmitInner(data);
    } finally {
      otpSubmitLock.current = false;
    }
  };

  const onOtpSubmitInner = async (data: OtpInput) => {
    const res = await verifyLoginOtpAction(phone, data.code);
    if (res.success) {
      if (res.tokens) {
        clientAuth.setGuestId(clientAuth.ensureGuestId());
        await mergeCommerceOnLogin((res.tokens as { accessToken: string }).accessToken);
        await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        await queryClient.invalidateQueries({ queryKey: queryKeys.wishlist });
      }

      // Notify all auth consumers that the session has changed.
      clientAuth.notifyAuthChange();

      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      // Wait for the /me query to refetch and confirm auth state before redirecting.
      await queryClient.refetchQueries({ queryKey: queryKeys.me, exact: true });
      setCelebrating(true);
      router.push(redirect);
    } else {
      setError(res.error || 'Invalid OTP');
    }
  };

  const displayPhone = phone.length >= 10
    ? `+91 ${phone.slice(-10).slice(0, 5)} ${phone.slice(-10).slice(5)}`
    : phone;

  const mascotState: MascotState = celebrating
    ? 'success'
    : isPhoneSubmitting || isOtpSubmitting
      ? 'loading'
      : error
        ? 'error'
        : step === 'otp'
          ? 'valid'
          : phoneDraft.length > 0
            ? 'typing'
            : focused
              ? 'focus'
              : 'idle';

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="w-full max-w-md"
    >
      <JunctionMascot state={mascotState} className="mx-auto mb-[-18px] w-40 sm:w-48" />

      <Card className="relative border-0 shadow-[0_18px_48px_-24px_rgba(17,24,39,0.35)]">
        <CardHeader className="space-y-2 pb-4">
          <div className="flex justify-center">
            <BrandLogoLink height={40} />
          </div>
          <CardTitle className="text-center text-2xl">
            {step === 'phone' ? 'Welcome to the Junction' : 'Verify your mobile'}
          </CardTitle>
          <CardDescription className="text-center">
            {step === 'phone'
              ? 'Sign in or create an account with your mobile number.'
              : `Enter the 6-digit code sent to ${displayPhone}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {step === 'phone' && (
            <form
              onSubmit={handlePhoneSubmit(onPhoneSubmit)}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="phone">Mobile Number</Label>
                <div className="flex gap-2">
                  <span className="flex items-center px-3 rounded-l-md border border-r-0 border-input bg-muted text-muted-foreground text-sm">
                    +91
                  </span>
                  <Input
                    id="phone"
                    type="tel"
                    autoComplete="tel"
                    placeholder="9876543210"
                    {...phoneField}
                    onFocus={() => setFocused(true)}
                    onChange={(e) => {
                      void phoneField.onChange(e);
                      const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setPhoneDraft(val);
                      if (error) setError(null);
                    }}
                    onBlur={(e) => {
                      void phoneField.onBlur(e);
                      setFocused(false);
                    }}
                    className="rounded-l-none"
                    inputMode="numeric"
                    maxLength={10}
                  />
                </div>
                {phoneErrors.phone && (
                  <p className="text-sm text-destructive">{phoneErrors.phone.message}</p>
                )}
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={isPhoneSubmitting}>
                {isPhoneSubmitting ? 'Sending code...' : 'Continue with Mobile'}
              </Button>
            </form>
          )}

          {step === 'otp' && (
            <form
              onSubmit={handleOtpSubmit(onOtpSubmit)}
              className="space-y-4"
            >
              <div className="space-y-2">
                <Label htmlFor="code">Verification Code</Label>
                <Input
                  id="code"
                  type="text"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  maxLength={6}
                  {...registerOtp('code')}
                  placeholder="123456"
                  className="text-center tracking-widest text-lg"
                />
                {otpErrors.code && (
                  <p className="text-sm text-destructive">{otpErrors.code.message}</p>
                )}
              </div>
              {error && <p className="text-sm text-destructive">{error}</p>}
              <Button type="submit" className="w-full" disabled={isOtpSubmitting}>
                {isOtpSubmitting ? 'Verifying...' : 'Verify & Sign In'}
              </Button>

              <div className="flex flex-col items-center gap-2 mt-4 text-sm">
                <button
                  type="button"
                  onClick={() => setStep('phone')}
                  className="text-muted-foreground hover:text-foreground underline underline-offset-4"
                >
                  Change mobile number
                </button>
                <button
                  type="button"
                  onClick={() => onPhoneSubmit({ phone })}
                  disabled={cooldown > 0 || isPhoneSubmitting}
                  className="text-primary hover:underline disabled:text-muted-foreground disabled:no-underline"
                >
                  {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
                </button>
              </div>
            </form>
          )}
        </CardContent>
      </Card>
    </motion.div>
  );
}
