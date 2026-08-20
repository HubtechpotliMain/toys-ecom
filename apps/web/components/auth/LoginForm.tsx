'use client';

import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { Label } from '@repo/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/card';
import { BrandLogoLink } from '@/components/common/BrandLogoLink';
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

  const onEmailSubmit = async (data: EmailInput) => {
    setError(null);
    setEmail(data.email);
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
  };

  const onOtpSubmit = async (data: OtpInput) => {
    setError(null);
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
      
      router.push(redirect);
      router.refresh();
    } else {
      setError(res.error || 'Invalid OTP');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35 }}
      className="w-full max-w-md"
    >
      <Card className="border-0 shadow-lg">
        <CardHeader className="space-y-3">
          <div className="flex justify-center">
            <BrandLogoLink height={48} />
          </div>
          <CardTitle className="text-2xl text-center">Welcome back</CardTitle>
          <CardDescription className="text-center">
            {step === 'email' 
              ? 'Sign in or create an account with your email.'
              : `Enter the 6-digit code sent to ${email}`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AnimatePresence mode="wait">
            {step === 'email' && (
              <motion.form
                key="email-form"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
                onSubmit={handleEmailSubmit(onEmailSubmit)}
                className="space-y-4"
              >
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input id="email" type="email" autoComplete="email" {...registerEmail('email')} placeholder="you@example.com" />
                  {emailErrors.email && (
                    <p className="text-sm text-destructive">{emailErrors.email.message}</p>
                  )}
                </div>
                {error && <p className="text-sm text-destructive">{error}</p>}
                <Button type="submit" className="w-full" disabled={isEmailSubmitting}>
                  {isEmailSubmitting ? 'Sending code...' : 'Continue with Email'}
                </Button>
              </motion.form>
            )}

            {step === 'otp' && (
              <motion.form
                key="otp-form"
                initial={{ opacity: 0, x: -20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 20 }}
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
              </motion.form>
            )}
          </AnimatePresence>
        </CardContent>
      </Card>
    </motion.div>
  );
}
