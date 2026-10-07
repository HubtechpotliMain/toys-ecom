'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Banknote, CreditCard, Package } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/common/PageHeader';
import { useSearchParams } from 'next/navigation';
import { orderApi } from '@/lib/api';
import type { OrderDetail } from '@/lib/api-types';
import { formatPrice } from '@/lib/format';
import { OrderSuccessCelebration } from './OrderSuccessCelebration';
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

  // Display only, from the order the API already returned. "Total paid" was
  // printed for COD orders too, which is simply untrue at this moment — the
  // courier has not collected anything yet.
  const isCod = String(order?.paymentMethod ?? '').toLowerCase() === 'cod';

  return (
    <div className="mx-auto max-w-lg py-12 text-center">
      <OrderSuccessCelebration />
      <PageHeader
        title="Order confirmed!"
        description={
          orderNumber
            ? `Thank you! Your order #${orderNumber} is confirmed.`
            : 'Thank you for your order.'
        }
      />

      {order && (
        <motion.dl
          className="mx-auto mb-6 max-w-sm divide-y divide-border/60 rounded-friendly border border-border/60 text-left text-sm"
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.35 }}
        >
          <div className="flex items-center justify-between gap-3 p-3">
            <dt className="text-muted-foreground">Payment</dt>
            <dd className="flex items-center gap-1.5 font-medium">
              {isCod ? (
                <>
                  <Banknote className="h-4 w-4 text-amber-600" aria-hidden />
                  Cash on delivery
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4 text-emerald-600" aria-hidden />
                  Paid online
                </>
              )}
            </dd>
          </div>
          <div className="flex items-center justify-between gap-3 p-3">
            <dt className="text-muted-foreground">{isCod ? 'Pay on delivery' : 'Total paid'}</dt>
            <dd className="font-semibold tabular-nums">{formatPrice(order.totalAmount)}</dd>
          </div>
        </motion.dl>
      )}

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Button asChild className="min-h-11 bg-spark-500 hover:bg-spark-600">
          <Link href={order ? `/account/orders/${order.id}` : '/account/orders'}>
            <Package className="mr-2 h-4 w-4" aria-hidden />
            Track order
          </Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/products">Continue shopping</Link>
        </Button>
      </div>
    </div>
  );
}
