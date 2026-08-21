import { Suspense } from 'react';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';
import { Skeleton } from '@repo/ui/skeleton';

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-friendly" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
