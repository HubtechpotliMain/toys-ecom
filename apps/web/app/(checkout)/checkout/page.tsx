import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { CheckoutShell } from '@/components/checkout/CheckoutShell';
import { CheckoutSkeleton } from '@/components/checkout/CheckoutSkeleton';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your toy order securely.',
};

export default function CheckoutPage() {
  return (
    <>
      <PageHeader title="Checkout" description="Secure checkout in a few simple steps" />
      <Suspense fallback={<CheckoutSkeleton />}>
        <CheckoutShell />
      </Suspense>
    </>
  );
}
