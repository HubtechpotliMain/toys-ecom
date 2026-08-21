import { Suspense } from 'react';
import { VerifyEmailClient } from '@/components/auth/VerifyEmailClient';
import { Skeleton } from '@repo/ui/skeleton';

export default function VerifyEmailPage() {
  return (
    <Suspense fallback={<Skeleton className="h-48 w-full rounded-friendly" />}>
      <VerifyEmailClient />
    </Suspense>
  );
}
