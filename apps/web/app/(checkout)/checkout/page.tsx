import type { Metadata } from 'next';
import { PageHeader } from '@/components/common/PageHeader';
import { CheckoutForm } from '@/components/checkout/CheckoutForm';

export const metadata: Metadata = {
  title: 'Checkout',
  description: 'Complete your toy order securely.',
};

export default function CheckoutPage() {
  return (
    <>
      <PageHeader title="Checkout" description="Enter your shipping details to complete your order" />
      <CheckoutForm />
    </>
  );
}
