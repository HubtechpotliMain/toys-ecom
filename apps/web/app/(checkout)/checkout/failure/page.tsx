import { Suspense } from 'react';
import { CheckoutFailureClient } from '@/components/checkout/CheckoutFailureClient';

export default function CheckoutFailurePage() {
  return (
    <Suspense fallback={<p className="py-12 text-center text-muted-foreground">Loading...</p>}>
      <CheckoutFailureClient />
    </Suspense>
  );
}
