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
import { JunctionMascot, type MascotState } from '@/components/auth/mascot/JunctionMascot';
import { mergeCommerceOnLogin } from '@/lib/commerce-merge';
import { queryKeys } from '@/lib/query-keys';
import { useQueryClient } from '@tanstack/react-query';
import { sendOtpAction, verifyLoginOtpAction } from '@/app/actions/auth';
import { clientAuth } from '@/lib/auth-client';

const emailSchema = z.object({ email: z.string().email('Please enter a valid email') });
const otpSchema = z.object({ code: z.string().length(6, 'OTP must be 6 digits') });

type EmailInput = z.infer<typeof emailSchema>;
type OtpInput = z.infer<typeof otpSchema>;

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const rawRedirect = searchParams.get('redirect') ?? '/account';
  const redirect = rawRedirect.startsWith('/') && !rawRedirect.startsWith('//') ? rawRedirect : '/account';
  
  const [step, setStep] = useState<'email' | 'otp'>('email');
  const [email, setEmail] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  // Mascot state machine inputs. Purely presentational — the mascot never
  // gates, delays or reorders anything the form does, so a dropped frame or
  // a disabled animation can never strand sign-in (same rule as the step
  // swap below).
  const [focused, setFocused] = useState(false);
  const [emailDraft, setEmailDraft] = useState('');
  const [celebrating, setCelebrating] = useState(false);

  // react-hook-form's `isSubmitting` is itself a React state update, so it lags one
  // render behind an actual click — two taps inside that window both start a Server
  // Action POST to /login. One of those requests then gets aborted client-side, and
  // its promise never settles cleanly, which stranded isSubmitting=true forever while
  // the OTHER (successful) submit's `setStep('otp')` still went through — a real,
  // reproduced split-brain state: the description text says "enter the code" while the
  // email form is still rendered, permanently disabled on "Sending code...". A ref
  // updates synchronously (no render lag), so it closes the race regardless of timing.
  const emailSubmitLock = useRef(false);
  const otpSubmitLock = useRef(false);

  const {
    register: registerEmail,
    handleSubmit: handleEmailSubmit,
    formState: { errors: emailErrors, isSubmitting: isEmailSubmitting },
  } = useForm<EmailInput>({ resolver: zodResolver(emailSchema) });

  const {
    register: registerOtp,
    handleSubmit: handleOtpSubmit,
    formState: { errors: otpErrors, isSubmitting: isOtpSubmitting },
  } = useForm<OtpInput>({ resolver: zodResolver(otpSchema) });

  const emailField = registerEmail('email');

  const onEmailSubmit = async (data: EmailInput) => {
    if (emailSubmitLock.current) return;
    emailSubmitLock.current = true;
    setError(null);
    setEmail(data.email);
    try {
      const res = await sendOtpAction(data.email);
      if (res.success) {
        setStep('otp');
        setCooldown(45);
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
      emailSubmitLock.current = false;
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
    const res = await verifyLoginOtpAction(email, data.code);
    if (res.success) {
      // The tokens are set in httpOnly cookies by Server Action.
      // Now merge cart
      if (res.tokens) {
        clientAuth.setGuestId(clientAuth.ensureGuestId()); // Ensure guest ID is set before merge
        await mergeCommerceOnLogin((res.tokens as { accessToken: string }).accessToken);
        await queryClient.invalidateQueries({ queryKey: queryKeys.cart });
        await queryClient.invalidateQueries({ queryKey: queryKeys.wishlist });
      }

      // `me` is the one canonical client-side auth-state query (see useAuth). Without
      // invalidating it here, its pre-login "logged out" result stays cached (5min
      // staleTime) after navigation, so RequireAuth reads isAuthenticated === false on
      // the very next render and bounces the just-signed-in user straight back to
      // /login — the "works only after a hard refresh" bug. Must resolve before we
      // navigate, not just fire-and-forget, so the destination route never sees stale
      // auth state.
      await queryClient.invalidateQueries({ queryKey: queryKeys.me });
      await queryClient.refetchQueries({ queryKey: queryKeys.me, exact: true });
      // Purely a visual beat. router.push fires on the very next line either
      // way — the celebration never delays or gates the navigation.
      setCelebrating(true);
      router.push(redirect);
    } else {
      setError(res.error || 'Invalid OTP');
    }
  };

  const emailLooksValid = emailSchema.safeParse({ email: emailDraft }).success;

  const mascotState: MascotState = celebrating
    ? 'success'
    : isEmailSubmitting || isOtpSubmitting
      ? 'loading'
      : error
        ? 'error'
        : step === 'otp' || emailLooksValid
          ? 'valid'
          : emailDraft.length > 0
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
      {/* MascotLayer — above the card so the mobile reading order is
          brand → mascot → form, and the email input stays near the top of
          the viewport where the keyboard will not cover it. */}
      <JunctionMascot state={mascotState} className="mx-auto mb-[-18px] w-40 sm:w-48" />

      <Card className="relative border-0 shadow-[0_18px_48px_-24px_rgba(17,24,39,0.35)]">
        <CardHeader className="space-y-2 pb-4">
          <div className="flex justify-center">
            <BrandLogoLink height={40} />
          </div>
          <CardTitle className="text-center text-2xl">
            {step === 'email' ? 'Welcome to the Junction' : 'Check your inbox'}
          </CardTitle>
          <CardDescription className="text-center">
            {step === 'email'
              ? 'Sign in or create an account with your email.'
              : `Enter the 6-digit code sent to ${email}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Deliberately plain conditional rendering, no AnimatePresence/motion.form and
              no CSS enter animation, unlike the rest of this file. The email->OTP step
              swap is a customer's one shot at completing sign-in — CheckoutAuthInline.tsx
              handles the identical transition the same way and has always been reliable.
              Auth-state UI must never be gated on an animation (library- or CSS-driven)
              actually committing a frame before the real form becomes interactive (see
              #8/#30 of the auth hardening brief: animation must never control auth
              state). If step-transition polish is wanted later, add it back deliberately
              and verify the underlying form is interactive from the first paint,
              independent of whether the animation itself ever visually completes. */}
            {step === 'email' && (
              <form
                onSubmit={handleEmailSubmit(onEmailSubmit)}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  {/* register() supplies its own onChange/onBlur — they must be
                      called first, then the mascot state updated, never replaced. */}
                  <Input
                    id="email"
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    {...emailField}
                    onFocus={() => setFocused(true)}
                    onChange={(e) => {
                      void emailField.onChange(e);
                      setEmailDraft(e.target.value);
                      if (error) setError(null);
                    }}
                    onBlur={(e) => {
                      void emailField.onBlur(e);
                      setFocused(false);
                    }}
                  />
                  {emailErrors.email && (
                    <p className="text-sm text-destructive">{emailErrors.email.message}</p>
                  )}
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={isEmailSubmitting}>
                  {isEmailSubmitting ? 'Sending code...' : 'Continue with Email'}
                </Button>
              </form>
            )}

            {step === 'otp' && (
              <form
                onSubmit={handleOtpSubmit(onOtpSubmit)}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="code">Security Code</Label>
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
                  {isOtpSubmitting ? 'Verifying...' : 'Sign In'}
                </Button>

                <div className="flex flex-col items-center gap-2 mt-4 text-sm">
                  <button
                    type="button"
                    onClick={() => setStep('email')}
                    className="text-muted-foreground hover:text-foreground underline underline-offset-4"
                  >
                    Change email address
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEmailSubmit(onEmailSubmit)()}
                    disabled={cooldown > 0 || isEmailSubmitting}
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
