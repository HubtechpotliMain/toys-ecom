'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@repo/ui/button';
import { useCancelOrder, useReorder } from '@/hooks/use-orders';
import { OrderInvoiceButton } from './OrderInvoiceButton';
import type { OrderDetail } from '@/lib/api-types';

interface OrderDetailActionsProps {
  order: OrderDetail;
}

export function OrderDetailActions({ order }: OrderDetailActionsProps) {
  const router = useRouter();
  const cancel = useCancelOrder();
  const reorder = useReorder();

  const handleCancel = async () => {
    if (!confirm('Cancel this order?')) return;
    await cancel.mutateAsync({ orderId: order.id });
    router.refresh();
  };

  const handleReorder = async () => {
    await reorder.mutateAsync(order.id);
    router.push('/cart');
  };

  return (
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
      {order.shipment?.trackingUrl && (
        <Button variant="outline" size="sm" asChild>
          <a href={order.shipment.trackingUrl} target="_blank" rel="noopener noreferrer">Track shipment</a>
        </Button>
      )}
      <OrderInvoiceButton orderId={order.id} />
      <Button variant="ghost" size="sm" asChild>
        <Link href="/account/support">Get support</Link>
      </Button>
    </div>
  );
}
