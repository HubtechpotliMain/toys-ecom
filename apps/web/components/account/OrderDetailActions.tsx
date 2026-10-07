'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@repo/ui/button';
import { useCancelOrder, useReorder } from '@/hooks/use-orders';
import { OrderInvoiceButton } from './OrderInvoiceButton';
import { paymentApi } from '@/lib/api';
import { clientAuth } from '@/lib/auth-client';
import { openCashfreeCheckout, PaymentWindowClosedError } from '@/lib/cashfree-checkout';
import { queryKeys } from '@/lib/query-keys';
import type { OrderDetail } from '@/lib/api-types';

interface OrderDetailActionsProps {
  order: OrderDetail;
}

export function OrderDetailActions({ order }: OrderDetailActionsProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const cancel = useCancelOrder();
  const reorder = useReorder();
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const handleCancel = async () => {
    if (!confirm('Cancel this order?')) return;
    await cancel.mutateAsync({ orderId: order.id });
    router.refresh();
  };

  const handleReorder = async () => {
    await reorder.mutateAsync(order.id);
    router.push('/cart');
  };

  // An online order whose payment never completed (modal closed, bank
  // declined, browser died mid-payment) stays payable from the account page.
  // This is the recovery path that avoids placing a second order: the same
  // order gets a fresh payment session, and the backend re-holds its stock.
  const awaitingPayment =
    order.paymentMethod !== 'cod' &&
    order.paymentStatus !== 'captured' &&
    (order.status === 'pending' || order.status === 'failed');

  const handlePayNow = async () => {
    setPayError(null);
    setPaying(true);
    try {
      const session = await paymentApi.createSession(order.id, undefined, '', clientAuth.ensureGuestId());
      if (!session.data) throw new Error('Could not start payment. Please try again.');
      const outcome = await openCashfreeCheckout(session.data);
      if (outcome === 'redirecting') return;
      const verified = await paymentApi.verify(order.id, undefined, '', clientAuth.ensureGuestId());
      if (verified.data?.paymentStatus === 'captured') {
        await queryClient.invalidateQueries({ queryKey: queryKeys.order(order.id) });
        await queryClient.invalidateQueries({ queryKey: queryKeys.orders });
        router.push(`/checkout/success?order=${verified.data.orderNumber}`);
        return;
      }
      if (verified.data?.status === 'failed') {
        setPayError('That attempt did not go through. Nothing has been charged — you can try again.');
        return;
      }
      setPayError('Your bank is still confirming the payment. This page will show the result — refresh in a moment.');
      await queryClient.invalidateQueries({ queryKey: queryKeys.order(order.id) });
    } catch (err) {
      if (err instanceof PaymentWindowClosedError) {
        setPayError('The payment window was closed. Nothing has been charged — you can try again whenever you are ready.');
      } else {
        setPayError(err instanceof Error ? err.message : 'Could not start the payment. Please try again.');
      }
    } finally {
      setPaying(false);
    }
  };

  // Exactly one action is promoted, and only when the order is in a state
  // that has an obvious next move: finish an interrupted payment, or follow
  // a parcel that is already out. Everything else is a peer in the row
  // below, so a settled order does not present six equally loud buttons.
  const primary = awaitingPayment ? (
    <Button onClick={handlePayNow} disabled={paying} className="w-full sm:w-auto">
      {paying ? 'Opening payment…' : 'Complete payment'}
    </Button>
  ) : order.shipment?.trackingUrl ? (
    <Button asChild className="w-full sm:w-auto">
      <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">
        Track shipment
      </a>
    </Button>
  ) : null;

  return (
    <div className="space-y-3">
      {primary}
      {payError && (
        <p
          className="rounded-lg bg-ember-600/10 px-3 py-2 text-sm text-ember-700"
          role="alert"
        >
          {payError}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {order.canCancel && (
          <Button variant="outline" size="sm" onClick={handleCancel} disabled={cancel.isPending}>
            Cancel order
          </Button>
        )}
        {order.canReturn && (
          <Button variant="outline" size="sm" asChild>
            <Link href={`/account/returns/new?orderId=${order.id}`}>Request return</Link>
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={handleReorder} disabled={reorder.isPending}>
          Reorder
        </Button>
        {/* Still offered as a secondary route when a payment is the promoted
            action, so a shipped-but-unpaid order never loses its tracking. */}
        {awaitingPayment && order.shipment?.trackingUrl && (
          <Button variant="outline" size="sm" asChild>
            <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">
              Track shipment
            </a>
          </Button>
        )}
        <OrderInvoiceButton orderId={order.id} />
        <Button variant="ghost" size="sm" asChild>
          <Link href="/account/support">Get support</Link>
        </Button>
      </div>
    </div>
  );
}
