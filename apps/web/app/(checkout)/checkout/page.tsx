import type { Metadata } from 'next';
import { PageHeader } from '@/components/common/PageHeader';
import { CheckoutShell } from '@/components/checkout/CheckoutShell';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your toy order securely.',
};

export default function CheckoutPage() {
  return (
    <>
      <PageHeader title="Checkout" description="Secure checkout in a few simple steps" />
      <CheckoutShell />
    </>
  );
}
