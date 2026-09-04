'use client';

import Link from 'next/link';
import { XCircle, Clock } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/common/PageHeader';
import { useRouter, useSearchParams } from 'next/navigation';
import { paymentApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { openCashfreeCheckout, PaymentWindowClosedError } from '@/lib/cashfree-checkout';
import { useCheckoutStore } from '@/stores/checkout-store';
import { useState } from 'react';

export function CheckoutFailureClient() {
  const router = useRouter();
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
  const [busy, setBusy] = useState<'retry' | 'check' | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const auth = () => ({ token: clientAuth.getAccessToken(), guestId: clientAuth.ensureGuestId() });

  /** Re-asks the backend (which asks Cashfree) and routes on the answer. */
  const checkStatus = async () => {
    if (!orderId) return;
    setBusy('check');
    setMessage(null);
    try {
      const { token, guestId } = auth();
      const verified = await paymentApi.verify(orderId, guestEmail || undefined, token, guestId);
      if (verified.data?.paymentStatus === 'captured') {
        useCheckoutStore.getState().reset();
        router.replace(`/checkout/success?order=${verified.data.orderNumber}`);
        return;
      }
      if (verified.data?.status === 'failed') {
        setMessage('Your bank has confirmed the payment did not go through. You can retry safely.');
        router.replace(`/checkout/failure?order=${orderNumber ?? ''}`);
        return;
      }
      setMessage('Still waiting for your bank. Please check again in a moment.');
    } catch (err) {
      setMessage(err instanceof Error ? err.message : 'Could not check the payment status. Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const retryPayment = async () => {
    if (!orderId) return;
    if (stillPending) {
      const proceed = window.confirm(
        'Your original payment may still be processing. If it goes through, retrying now could result in being charged twice. Continue anyway?',
      );
      if (!proceed) return;
    }
    setBusy('retry');
    setMessage(null);
    try {
      const { token, guestId } = auth();
      const session = await paymentApi.createSession(orderId, guestEmail || undefined, token, guestId);
      if (!session.data) throw new Error('Could not start payment. Please try again.');
      const outcome = await openCashfreeCheckout(session.data);
      if (outcome === 'redirecting') return;
      const verified = await paymentApi.verify(orderId, guestEmail || undefined, token, guestId);
      if (verified.data?.paymentStatus === 'captured') {
        useCheckoutStore.getState().reset();
        router.replace(`/checkout/success?order=${verified.data.orderNumber}`);
        return;
      }
      if (verified.data?.status === 'failed') {
        setMessage('That attempt did not go through. Nothing has been charged — you can try again.');
        return;
      }
      // Genuinely still processing (UPI approval in the banking app) — hand
      // over to the polling page instead of silently doing nothing.
      router.replace(`/checkout/callback?order_id=cf_${orderNumber ?? ''}`);
    } catch (err) {
      if (err instanceof PaymentWindowClosedError) {
        setMessage('The payment window was closed. Nothing has been charged — you can try again whenever you are ready.');
      } else {
        setMessage(err instanceof Error ? err.message : 'Could not retry the payment. Please try again.');
      }
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="mx-auto max-w-lg py-12 text-center">
      {stillPending ? (
        <Clock className="mx-auto h-16 w-16 text-amber-500" aria-hidden />
      ) : (
        <XCircle className="mx-auto h-16 w-16 text-destructive" aria-hidden />
      )}
      <PageHeader
        title={stillPending ? 'Still confirming your payment' : 'Payment failed'}
        description={
          stillPending
            ? `We're still waiting for your bank/UPI app to confirm payment for order #${orderNumber}. If it completes, we'll update your order automatically — you can check the status below or in your order history before retrying.`
            : orderNumber
              ? `We couldn't process payment for order #${orderNumber}. Nothing has been charged — you can try again.`
              : 'Your payment could not be processed. Nothing has been charged.'
        }
      />
      {message && (
        <p className="mb-4 text-sm text-muted-foreground" role="status" aria-live="polite">
          {message}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        {orderId && stillPending && (
          <Button className="min-h-11" onClick={checkStatus} disabled={busy !== null}>
            {busy === 'check' ? 'Checking…' : 'Check payment status'}
          </Button>
        )}
        {orderId && (
          <Button
            className="min-h-11"
            variant={stillPending ? 'outline' : 'default'}
            onClick={retryPayment}
            disabled={busy !== null}
          >
            {busy === 'retry' ? 'Opening payment…' : 'Retry payment'}
          </Button>
        )}
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/account/orders">View my orders</Link>
        </Button>
        <Button asChild variant="ghost" className="min-h-11">
          <Link href="/cart">Back to cart</Link>
        </Button>
      </div>
    </div>
  );
}
