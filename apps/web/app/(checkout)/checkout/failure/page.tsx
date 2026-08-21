import { Suspense } from 'react';
import { CheckoutFailureClient } from '@/components/checkout/CheckoutFailureClient';
import { LoadingRows } from '@/components/common/LoadingRows';

export default function CheckoutFailurePage() {
  return (
    <Suspense fallback={<LoadingRows rows={3} />}>
      <CheckoutFailureClient />
    </Suspense>
  );
}
