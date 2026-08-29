'use client';

import Link from 'next/link';
import { XCircle } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/common/PageHeader';
import { useSearchParams } from 'next/navigation';
import { paymentApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { useCheckoutStore } from '@/stores/checkout-store';
import { useState } from 'react';

export function CheckoutFailureClient() {
  const params = useSearchParams();
  const orderNumber = params.get('order');
  // Set by CheckoutCallbackClient when verification polling timed out
  // without Cashfree ever reporting a definitive failure — the payment may
  // still be settling (common with delayed UPI approval) rather than having
  // actually failed. Steer the customer away from an immediate retry, which
  // risks a confusing double-payment attempt if the original goes through.
  const stillPending = params.get('pending') === '1';
  const orderId = useCheckoutStore((s) => s.orderId);
  const guestEmail = useCheckoutStore((s) => s.guestEmail);
  const buyNowVariantId = useCheckoutStore((s) => s.buyNowVariantId);
  const buyNowQuantity = useCheckoutStore((s) => s.buyNowQuantity);
  const [retrying, setRetrying] = useState(false);

  const retryPayment = async () => {
    if (!orderId) return;
    if (stillPending) {
      const proceed = window.confirm(
        "Your original payment may still be processing. If it goes through, retrying now could result in being charged twice. Continue anyway?",
      );
      if (!proceed) return;
    }
    setRetrying(true);
    try {
      const token = clientAuth.getAccessToken();
      const guestId = clientAuth.ensureGuestId();
      const session = await paymentApi.createSession(orderId, guestEmail || undefined, buyNowVariantId || undefined, buyNowQuantity || undefined, token, guestId);
      if (session.data?.paymentSessionId) {
        const mode = process.env.NEXT_PUBLIC_CASHFREE_ENV === 'production' ? 'production' : 'sandbox';
        const { load } = await import('@cashfreepayments/cashfree-js');
        const cashfree = await load({ mode });
        await cashfree.checkout({ paymentSessionId: session.data.paymentSessionId, redirectTarget: '_modal' });
        const verified = await paymentApi.verify(orderId, guestEmail || undefined, token, guestId);
        if (verified.data?.paymentStatus === 'captured') {
          window.location.href = `/checkout/success?order=${verified.data.orderNumber}`;
        }
      }
    } finally {
      setRetrying(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg py-12 text-center">
      <XCircle className="mx-auto h-16 w-16 text-destructive" aria-hidden />
      <PageHeader
        title={stillPending ? 'Still confirming your payment' : 'Payment failed'}
        description={
          stillPending
            ? `We're still waiting for your bank/UPI app to confirm payment for order #${orderNumber}. If it completes, we'll update your order automatically — check your order history in a few minutes before retrying.`
            : orderNumber
              ? `We couldn't process payment for order #${orderNumber}. You can try again.`
              : 'Your payment could not be processed.'
        }
      />
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        {orderId && (
          <Button className="min-h-11" onClick={retryPayment} disabled={retrying}>
            {retrying ? 'Retrying...' : 'Retry payment'}
          </Button>
        )}
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/cart">Back to cart</Link>
        </Button>
      </div>
    </div>
  );
}
