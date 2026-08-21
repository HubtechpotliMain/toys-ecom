import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PageHeader } from '@/components/common/PageHeader';
import { CheckoutShell } from '@/components/checkout/CheckoutShell';
import { LoadingRows } from '@/components/common/LoadingRows';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your toy order securely.',
};

export default function CheckoutPage() {
  return (
    <>
      <PageHeader title="Checkout" description="Secure checkout in a few simple steps" />
      <Suspense fallback={<LoadingRows rows={4} />}>
        <CheckoutShell />
      </Suspense>
    </>
  );
}
