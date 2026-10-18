'use client';

import Link from 'next/link';
import { XCircle, Clock } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { cn } from '@/lib/utils';
import { useRouter, useSearchParams } from 'next/navigation';
import { paymentApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { openCashfreeCheckout, PaymentWindowClosedError } from '@/lib/cashfree-checkout';
import { useCheckoutStore } from '@/stores/checkout-store';
import { markPurchaseConfirmed } from '@/lib/analytics/events';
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
  const guestPhone = useCheckoutStore((s) => s.guestPhone);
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
      const verified = await paymentApi.verify(orderId, guestPhone || undefined, token, guestId);
      if (verified.data?.paymentStatus === 'captured') {
        markPurchaseConfirmed(verified.data.orderNumber);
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
      const session = await paymentApi.createSession(orderId, guestPhone || undefined, token, guestId);
      if (!session.data) throw new Error('Could not start payment. Please try again.');
      const outcome = await openCashfreeCheckout(session.data);
      if (outcome === 'redirecting') return;
      const verified = await paymentApi.verify(orderId, guestPhone || undefined, token, guestId);
      if (verified.data?.paymentStatus === 'captured') {
        markPurchaseConfirmed(verified.data.orderNumber);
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
    <div className="mx-auto max-w-md py-10 text-center sm:py-14">
      <span
        className={cn(
          'mx-auto flex h-16 w-16 items-center justify-center rounded-full',
          stillPending ? 'bg-sunrise-500/12 text-sunrise-500' : 'bg-destructive/10 text-destructive',
        )}
      >
        {stillPending ? (
          <Clock className="h-8 w-8" aria-hidden />
        ) : (
          <XCircle className="h-8 w-8" aria-hidden />
        )}
      </span>

      <h1 className="mt-5 text-[26px] font-bold leading-tight tracking-[-0.02em] text-surface-ink sm:text-[30px]">
        {stillPending ? 'Still confirming your payment' : "Payment couldn't be completed"}
      </h1>

      {/* The reassurance comes first and in plain words, because the single
          question a shopper has on this screen is whether they have been
          charged. The wording is unchanged from the version this replaces. */}
      <p className="mx-auto mt-2 max-w-sm text-[15px] leading-snug text-surface-ink-muted">
        {stillPending
          ? `We're still waiting for your bank or UPI app to confirm payment for order #${orderNumber}. If it completes, we'll update your order automatically — check the status below or in your order history before retrying.`
          : orderNumber
            ? `We couldn't process payment for order #${orderNumber}. Nothing has been charged — you can try again.`
            : 'Your payment could not be processed. Nothing has been charged.'}
      </p>

      {message && (
        <p
          className="mx-auto mt-4 max-w-sm rounded-friendly bg-surface-mist px-3 py-2.5 text-[14px] leading-snug text-surface-ink"
          role="status"
          aria-live="polite"
        >
          {message}
        </p>
      )}

      {/* One primary action, then quieter ways out. The previous row put four
          equally-weighted buttons side by side, so the safe next step and the
          escape hatch looked like the same kind of decision. */}
      <div className="mt-7 space-y-2.5">
        {orderId && stillPending && (
          <Button
            className="h-12 w-full bg-spark-500 text-[15px] font-semibold text-surface-ink hover:bg-spark-600"
            onClick={checkStatus}
            disabled={busy !== null}
          >
            {busy === 'check' ? 'Checking…' : 'Check payment status'}
          </Button>
        )}
        {orderId && (
          <Button
            className={cn(
              'h-12 w-full text-[15px] font-semibold',
              stillPending ? '' : 'bg-spark-500 text-surface-ink hover:bg-spark-600',
            )}
            variant={stillPending ? 'outline' : 'default'}
            onClick={retryPayment}
            disabled={busy !== null}
          >
            {busy === 'retry' ? 'Opening payment…' : 'Try again'}
          </Button>
        )}
        <div className="flex items-center justify-center gap-5 pt-1 text-[14px] font-medium">
          <Link href="/account/orders" className="text-joy-700 hover:underline">
            View my orders
          </Link>
          <Link href="/cart" className="text-surface-ink-muted hover:underline">
            Back to cart
          </Link>
        </div>
      </div>
    </div>
  );
}
