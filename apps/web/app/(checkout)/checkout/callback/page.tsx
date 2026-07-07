import { Suspense } from 'react';
import { CheckoutCallbackClient } from '@/components/checkout/CheckoutCallbackClient';

export default function CheckoutCallbackPage() {
  return (
    <Suspense fallback={<p className="py-12 text-center text-muted-foreground">Verifying payment...</p>}>
      <CheckoutCallbackClient />
    </Suspense>
  );
}
