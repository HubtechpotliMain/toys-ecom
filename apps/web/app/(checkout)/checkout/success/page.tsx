import { Suspense } from 'react';
import { CheckoutSuccessClient } from '@/components/checkout/CheckoutSuccessClient';

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<p className="py-12 text-center text-muted-foreground">Loading...</p>}>
      <CheckoutSuccessClient />
    </Suspense>
  );
}
