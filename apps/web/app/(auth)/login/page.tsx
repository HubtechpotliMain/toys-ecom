import type { Metadata } from 'next';
import { Suspense } from 'react';
import { LoginForm } from '@/components/auth/LoginForm';
import { Skeleton } from '@repo/ui/skeleton';

export const metadata: Metadata = {
  title: 'Sign In',
};

export default function LoginPage() {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full rounded-friendly" />}>
      <LoginForm />
    </Suspense>
  );
}
