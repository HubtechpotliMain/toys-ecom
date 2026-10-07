'use client';

import Link from 'next/link';
import { Inbox } from 'lucide-react';
import { Skeleton } from '@repo/ui/skeleton';
import { StatusBadge } from '@/components/status-badge';
import { PaymentBadge } from '@/components/orders/payment-badge';
import type { OrderListItem } from '@/lib/api';
import { formatCurrency, formatDateTime } from '@/lib/utils';

/**
 * Phone/tablet presentation of the orders list.
 *
 * A data table cannot be made to fit 390px without either shrinking the type
 * past readability or leaving the page horizontally scrollable — which is what
 * the orders screen did. One card per order carries the same seven facts the
 * desktop table shows, stacked, with the whole card as the link target.
 */
export function OrderCardList({
  items,
  loading,
  selected,
  onToggle,
}: {
  items: OrderListItem[];
  loading?: boolean;
  selected: Set<string>;
  onToggle: (id: string) => void;
}) {
  if (loading) {
    return (
      <div className="space-y-3">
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
        <p className="text-sm text-muted-foreground">No orders match these filters.</p>
      </div>
    );
  }

  return (
    <ul className="space-y-3">
      {items.map((order) => {
        const secondary =
          order.customerEmail && order.customerEmail !== order.customerName
            ? order.customerEmail
            : order.customerPhone && order.customerPhone !== order.customerName
              ? order.customerPhone
              : null;

        return (
          <li
            key={order.id}
            className="rounded-[12px] border border-black/[0.06] bg-card shadow-soft"
          >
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
                  <Link
                    href={`/orders/${order.id}`}
                    className="truncate font-medium text-primary hover:underline"
                  >
                    {order.orderNumber}
                  </Link>
                  <span className="shrink-0 font-semibold tabular-nums">
                    {formatCurrency(order.totalAmount)}
                  </span>
                </div>

                <p className="mt-1 truncate text-sm">{order.customerName || '—'}</p>
                {secondary ? (
                  <p className="truncate text-xs text-muted-foreground">{secondary}</p>
                ) : null}

                {/* Order state and payment state read as one row of pills, with
                    the money line directly under the payment pill — the same
                    hierarchy as the desktop table, so an operator moving
                    between phone and desk is reading the same shapes. */}
                <div className="mt-3 flex flex-wrap items-start gap-x-2 gap-y-1">
                  <StatusBadge status={order.status} />
                  <PaymentBadge
                    paymentMethod={order.paymentMethod}
                    paymentStatus={order.paymentStatus}
                    totalAmount={order.totalAmount}
                  />
                </div>

                <div className="mt-3 flex items-center justify-between gap-3 border-t border-black/[0.06] pt-3">
                  <span className="text-xs text-muted-foreground">
                    {formatDateTime(order.createdAt)} · {order.itemCount} item
                    {order.itemCount === 1 ? '' : 's'}
                  </span>
                  <Link
                    href={`/orders/${order.id}`}
                    className="text-sm font-medium text-primary hover:underline"
                  >
                    View order
                  </Link>
                </div>
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
