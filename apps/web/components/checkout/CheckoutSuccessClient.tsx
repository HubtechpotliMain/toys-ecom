'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { CheckCircle } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/common/PageHeader';
import { useSearchParams } from 'next/navigation';
import { orderApi } from '@/lib/api';
import type { OrderDetail } from '@/lib/api-types';
import { formatPrice } from '@/lib/format';
import { fbqPurchaseOnce, takePendingOrder } from '@/lib/meta-pixel';

export function CheckoutSuccessClient() {
  const params = useSearchParams();
  const orderNumber = params.get('order');
  const [order, setOrder] = useState<OrderDetail | null>(null);

  // Meta Pixel Purchase, once per order number. The value comes from the cart
  // snapshot stashed at "Place order" (works for guests too); if that is
  // missing (direct visit, storage cleared) the order detail below fills it
  // in for signed-in shoppers.
  useEffect(() => {
    if (!orderNumber) return;
    const pending = takePendingOrder();
    if (pending) fbqPurchaseOnce(orderNumber, pending);
  }, [orderNumber]);
  useEffect(() => {
    if (!orderNumber || !order) return;
    fbqPurchaseOnce(orderNumber, {
      value: Number(order.totalAmount) || 0,
      numItems: order.items?.reduce((n, i) => n + (i.quantity ?? 0), 0) ?? 0,
      // Order lines carry a slug/SKU snapshot rather than the product id; the
      // stashed cart snapshot (above) is the authoritative source of ids.
      contentIds: order.items?.map((i) => i.productSlug ?? i.variantSku) ?? [],
      contents:
        order.items?.map((i) => ({ id: i.productSlug ?? i.variantSku, quantity: i.quantity ?? 1, item_price: Number(i.unitPrice ?? 0) || 0 })) ?? [],
    });
  }, [orderNumber, order]);

  useEffect(() => {
    // Auth is via HttpOnly cookie attached by /api/proxy server-side.
    if (!orderNumber) return;
    orderApi.getOrders('').then((res) => {
      const match = res.data?.find((o) => o.orderNumber === orderNumber);
      if (match) {
        orderApi.getOrder(match.id, '').then((detail) => setOrder(detail.data ?? null));
      }
    }).catch(() => {
      // Guest checkout has no session to list orders from — order summary stays hidden.
    });
  }, [orderNumber]);

  return (
    <div className="mx-auto max-w-lg py-12 text-center">
      <motion.div initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.4 }}>
        <CheckCircle className="mx-auto h-16 w-16 text-success" aria-hidden />
      </motion.div>
      <PageHeader
        title="Order confirmed!"
        description={
          orderNumber
            ? `Thank you! Your order #${orderNumber} is confirmed.`
            : 'Thank you for your order.'
        }
      />
      {order && (
        <p className="mb-6 text-sm text-muted-foreground">
          Total paid: {formatPrice(order.totalAmount)}
        </p>
      )}
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button asChild className="min-h-11 bg-spark-500 hover:bg-spark-600">
          <Link href={order ? `/account/orders/${order.id}` : '/account/orders'}>Track order</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/products">Continue shopping</Link>
        </Button>
      </div>
    </div>
  );
}
