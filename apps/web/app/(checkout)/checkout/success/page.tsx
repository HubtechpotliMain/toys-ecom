import { Suspense } from 'react';
import { CheckoutSuccessClient } from '@/components/checkout/CheckoutSuccessClient';
import { LoadingRows } from '@/components/common/LoadingRows';

export default function CheckoutSuccessPage() {
  return (
    <Suspense fallback={<LoadingRows rows={4} />}>
      <CheckoutSuccessClient />
    </Suspense>
  );
}
