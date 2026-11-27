'use client';

import Link from 'next/link';
import { Inbox } from 'lucide-react';
import { Skeleton } from '@repo/ui/skeleton';
import type { OrderListItem } from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { CourierShipmentCell, OrderStatusBadge, PaymentStateBadge } from './order-badges';
import { CopyOrderId, OrderRowMenu } from './order-row-menu';
import { NextActionButton, OrderThumb, itemsLabel } from './orders-table-columns';

/**
 * Phone/tablet presentation of the orders list.
 *
 * A data table cannot be made to fit 390px without either shrinking the type
 * past readability or leaving the page horizontally scrollable. One card per
 * order carries the same facts as the desktop table — order status, payment
 * state and shipment kept as separate pills — stacked, with the next action
 * on the footer line.
 */
export function OrderCardList({
  items,
  loading,
  selected,
  onToggle,
  emptyMessage = 'No orders match these filters.',
}: {
  items: OrderListItem[];
  loading?: boolean;
  selected: Set<string>;
  onToggle: (id: string) => void;
  emptyMessage?: string;
}) {
  if (loading) {
    return (
      <div className="space-y-3" aria-busy="true">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="rounded-[12px] border border-black/[0.06] bg-card p-4 shadow-soft">
            <Skeleton className="h-4 w-40" />
            <Skeleton className="mt-3 h-4 w-32" />
            <Skeleton className="mt-3 h-6 w-24" />
          </div>
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="rounded-[12px] border border-black/[0.06] bg-card px-4 py-14 text-center shadow-soft">
        <span className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Inbox className="h-5 w-5" />
        </span>
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((order) => {
        const secondary =
          order.customerPhone && order.customerPhone !== order.customerName
            ? order.customerPhone
            : order.customerEmail && order.customerEmail !== order.customerName
              ? order.customerEmail
              : null;

        return (
          <li key={order.id} className="rounded-[12px] border border-black/[0.06] bg-card shadow-soft">
            <div className="flex items-start gap-3 p-4">
              <input
                type="checkbox"
                className="mt-1"
                aria-label={`Select ${order.orderNumber}`}
                checked={selected.has(order.id)}
                onChange={() => onToggle(order.id)}
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-0.5">
                    <Link href={`/orders/${order.id}`} className="min-w-0 truncate font-semibold hover:underline">
                      {order.orderNumber}
                    </Link>
                    <CopyOrderId orderNumber={order.orderNumber} />
                  </span>
                  <span className="shrink-0 text-base font-bold tabular-nums">{formatCurrency(order.totalAmount)}</span>
                </div>

                <div className="mt-1.5 flex items-center gap-3">
                  <OrderThumb order={order} size={44} />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{order.customerName || '—'}</p>
                    {secondary ? <p className="truncate text-xs text-muted-foreground">{secondary}</p> : null}
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-start gap-x-2 gap-y-1.5">
                  <OrderStatusBadge status={order.status} />
                  <PaymentStateBadge paymentState={order.paymentState} paymentMethod={order.paymentMethod} />
                  <CourierShipmentCell orderStatus={order.status} shipment={order.shipment} courierShipment={order.courierShipment} />
                </div>

                <div className="mt-3 flex items-center justify-between gap-3 border-t border-black/[0.06] pt-3">
                  <p className="min-w-0 truncate text-xs text-muted-foreground">
                    {formatDateTime(order.createdAt)} · {itemsLabel(order)}
                  </p>
                  <div className="flex shrink-0 items-center gap-1">
                    <NextActionButton order={order} />
                    <OrderRowMenu order={order} />
                  </div>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
