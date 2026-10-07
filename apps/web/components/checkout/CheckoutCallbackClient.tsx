'use client';

import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { useCheckout } from '@/hooks/use-checkout';
import { useCheckoutStore } from '@/stores/checkout-store';

// UPI collect/intent payments routinely take 15-90s for the customer to
// approve in their banking app after Cashfree's modal reports "processing".
// A single immediate verify call sees the payment as neither captured nor
// failed (still genuinely in progress) and would wrongly send the customer
// to the failure page while their payment goes on to succeed moments later
// via webhook. Poll a few times with backoff before giving up.
const POLL_INTERVAL_MS = 4000;
const MAX_POLLS = 10; // ~40s of polling, matching typical UPI approval latency

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function CheckoutCallbackClient() {
  const router = useRouter();
  const params = useSearchParams();
  const { verifyPayment } = useCheckout();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const cfOrderId = params.get('order_id');
    if (!cfOrderId) {
      router.replace('/checkout/failure');
      return;
    }
    const orderNumber = cfOrderId.replace(/^cf_/, '');
    const orderId = useCheckoutStore.getState().orderId;
    if (!orderId) {
      // No local record of the order (different browser, cleared storage,
      // or the store was already reset because this order is done). We
      // cannot verify from here, so never claim success — the webhook
      // settles the order server-side and the account page shows the truth.
      router.replace(`/checkout/failure?order=${orderNumber}&pending=1`);
      return;
    }

    let cancelled = false;

    async function poll() {
      for (let i = 0; i < MAX_POLLS; i++) {
        if (cancelled) return;
        setAttempt(i + 1);
        try {
          const result = await verifyPayment(orderId as string);
          if (result?.paymentStatus === 'captured') {
            router.replace(`/checkout/success?order=${result.orderNumber}`);
            return;
          }
          if (result?.status === 'failed') {
            router.replace(`/checkout/failure?order=${orderNumber}`);
            return;
          }
          // still 'pending' — wait and retry
        } catch {
          // network hiccup — keep polling rather than failing the order outright
        }
        await sleep(POLL_INTERVAL_MS);
      }
      if (!cancelled) {
        // Genuinely still unresolved after ~40s — send to failure with a
        // clear "still processing" message rather than a flat "failed" one;
        // the webhook will still confirm the order if it settles later.
        router.replace(`/checkout/failure?order=${orderNumber}&pending=1`);
      }
    }

    void poll();
    return () => {
      cancelled = true;
    };
  }, [params, router, verifyPayment]);

  return (
    <div className="mx-auto flex min-h-[50vh] max-w-md flex-col items-center justify-center px-4 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-mist">
        <Loader2 className="h-6 w-6 animate-spin text-joy-600" aria-hidden />
      </span>
      <h1 className="mt-5 text-[20px] font-bold tracking-[-0.01em] text-surface-ink">
        Confirming your payment
      </h1>
      <p className="mt-2 text-[15px] leading-snug text-surface-ink-muted" role="status" aria-live="polite">
        {attempt > 1
          ? 'Still waiting for your bank. This can take up to a minute for UPI.'
          : 'This only takes a moment.'}
      </p>
      {/* An explicit instruction, because the one thing that can actually lose
          this payment is the shopper closing the tab while it settles. */}
      <p className="mt-4 text-[13px] text-surface-ink-muted">
        Please don&rsquo;t close this page or press back.
      </p>
    </div>
  );
}
