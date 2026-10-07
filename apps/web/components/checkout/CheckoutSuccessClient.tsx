'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Banknote, CreditCard, Package } from 'lucide-react';
import { Button } from '@repo/ui/button';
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
        order.items?.map((i) => ({
          id: i.productSlug ?? i.variantSku,
          quantity: i.quantity ?? 1,
          item_price: Number(i.unitPrice ?? 0) || 0,
        })) ?? [],
    });
  }, [orderNumber, order]);

  useEffect(() => {
    // Auth is via HttpOnly cookie attached by /api/proxy server-side.
    if (!orderNumber) return;
    orderApi
      .getOrders('')
      .then((res) => {
        const match = res.data?.find((o) => o.orderNumber === orderNumber);
        if (match) {
          orderApi.getOrder(match.id, '').then((detail) => setOrder(detail.data ?? null));
        }
      })
      .catch(() => {
        // Guest checkout has no session to list orders from — summary stays hidden.
      });
  }, [orderNumber]);

  // Display only, from the order the API already returned. "Total paid" was
  // printed for COD orders too, which is simply untrue at this moment — the
  // courier has not collected anything yet.
  const isCod = String(order?.paymentMethod ?? '').toLowerCase() === 'cod';

  return (
    <div className="mx-auto max-w-md py-10 text-center sm:py-14">
      <OrderSuccessCelebration />

      <h1 className="mt-5 text-[26px] font-bold leading-tight tracking-[-0.02em] text-surface-ink sm:text-[30px]">
        Order confirmed
      </h1>
      <p className="mx-auto mt-2 max-w-sm text-[15px] leading-snug text-surface-ink-muted">
        {orderNumber
          ? 'Thank you! We have started getting your order ready.'
          : 'Thank you for your order.'}
      </p>

      {orderNumber ? (
        <p className="mt-4 inline-flex items-center gap-2 rounded-button bg-surface-mist px-3 py-1.5 text-[13px] font-semibold tabular-nums text-surface-ink">
          Order #{orderNumber}
        </p>
      ) : null}

      {/* Figures only when the API actually returned the order. A confirmation
          screen that invents an amount is worse than one that omits it. */}
      {order && (
        <dl className="mx-auto mt-6 max-w-xs space-y-2.5 border-t border-border/70 pt-5 text-left text-[14px] animate-rise-in">
          <div className="flex items-center justify-between gap-3">
            <dt className="text-surface-ink-muted">Payment</dt>
            <dd className="flex items-center gap-1.5 font-medium text-surface-ink">
              {isCod ? (
                <>
                  <Banknote className="h-4 w-4 text-joy-700" aria-hidden />
                  Cash on delivery
                </>
              ) : (
                <>
                  <CreditCard className="h-4 w-4 text-forest-600" aria-hidden />
                  Paid online
                </>
              )}
            </dd>
          </div>
          <div className="flex items-baseline justify-between gap-3">
            <dt className="text-surface-ink-muted">{isCod ? 'Pay on delivery' : 'Total paid'}</dt>
            <dd className="text-[19px] font-bold tabular-nums text-surface-ink">
              {formatPrice(order.totalAmount)}
            </dd>
          </div>
        </dl>
      )}

      <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
        <Button
          asChild
          className="h-12 bg-spark-500 px-6 text-[15px] font-semibold text-surface-ink hover:bg-spark-600"
        >
          <Link href={order ? `/account/orders/${order.id}` : '/account/orders'}>
            <Package className="mr-2 h-4 w-4" aria-hidden />
            Track order
          </Link>
        </Button>
        <Button asChild variant="outline" className="h-12 px-6 text-[15px]">
          <Link href="/products">Continue shopping</Link>
        </Button>
      </div>
    </div>
  );
}
