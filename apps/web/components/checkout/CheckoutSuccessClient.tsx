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

export function CheckoutSuccessClient() {
  const params = useSearchParams();
  const orderNumber = params.get('order');
  const [order, setOrder] = useState<OrderDetail | null>(null);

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
        <Button asChild className="min-h-11 bg-joy-700 hover:bg-joy-600">
          <Link href={order ? `/account/orders/${order.id}` : '/account/orders'}>Track order</Link>
        </Button>
        <Button asChild variant="outline" className="min-h-11">
          <Link href="/products">Continue shopping</Link>
        </Button>
      </div>
    </div>
  );
}
