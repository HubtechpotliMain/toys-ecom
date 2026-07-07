'use client';

import { useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCheckout } from '@/hooks/use-checkout';
import { useCheckoutStore } from '@/stores/checkout-store';

export function CheckoutCallbackClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { verifyPayment } = useCheckout();

  useEffect(() => {
    const cfOrderId = params.get('order_id');
    if (!cfOrderId) {
      router.replace('/checkout/failure');
      return;
    }
    const orderNumber = cfOrderId.replace(/^cf_/, '');
    const orderId = useCheckoutStore.getState().orderId;
    if (!orderId) {
      router.replace(`/checkout/success?order=${orderNumber}`);
      return;
    }
    verifyPayment(orderId)
      .then((result) => {
        if (result?.paymentStatus === 'captured') {
          router.replace(`/checkout/success?order=${result.orderNumber}`);
        } else {
          router.replace(`/checkout/failure?order=${orderNumber}`);
        }
      })
      .catch(() => router.replace(`/checkout/failure?order=${orderNumber}`));
  }, [params, router, verifyPayment]);

  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <p className="text-muted-foreground" role="status" aria-live="polite">Verifying payment...</p>
    </div>
  );
}
