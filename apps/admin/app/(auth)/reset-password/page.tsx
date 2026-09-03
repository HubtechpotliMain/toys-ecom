import { Suspense } from 'react';
import ResetPasswordForm from './reset-password-form';

export const metadata = { title: 'Reset password · Khilona Junction Admin' };

export default function ResetPasswordPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-[100dvh] items-center justify-center text-sm text-muted-foreground">
          Loading…
        </div>
      }
    >
      <ResetPasswordForm />
    </Suspense>
  );
}
