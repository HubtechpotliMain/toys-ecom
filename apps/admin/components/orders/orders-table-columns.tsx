'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import type { ColumnDef } from '@tanstack/react-table';
import { Button } from '@repo/ui/button';
import type { OrderListItem } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import { ORDER_COLUMN_WIDTHS } from '@/app/(dashboard)/orders/order-list-layout';
import { NextActionLabel, OrderStatusBadge, PaymentStateBadge, ShipmentBadge } from './order-badges';

/** Column id → server sort keys (asc, desc). Columns not listed are not sortable. */
export const SORTABLE: Record<string, [string, string]> = {
  orderNumber: ['number_asc', 'number_desc'],
  status: ['status_asc', 'status_desc'],
  totalAmount: ['total_asc', 'total_desc'],
  createdAt: ['oldest', 'newest'],
};

export function sortToState(sort: string): { id: string; desc: boolean }[] {
  for (const [id, [asc, desc]] of Object.entries(SORTABLE)) {
    if (sort === asc) return [{ id, desc: false }];
    if (sort === desc) return [{ id, desc: true }];
  }
  return [];
}

/** Column budget lives with its layout test so the table can never overflow. */
const ORDER_TABLE_WIDTHS = { ...ORDER_COLUMN_WIDTHS, next: ORDER_COLUMN_WIDTHS.actions };

function customerSecondary(o: OrderListItem) {
  if (o.customerPhone && o.customerPhone !== o.customerName) return o.customerPhone;
  if (o.customerEmail && o.customerEmail !== o.customerName) return o.customerEmail;
  return o.shippingCity ?? null;
}

export function itemsLabel(o: Pick<OrderListItem, 'itemCount' | 'unitCount'>) {
  const lines = o.itemCount ?? 0;
  const units = o.unitCount ?? lines;
  const product = `${lines} product${lines === 1 ? '' : 's'}`;
  return units !== lines ? `${product} · ${units} units` : product;
}

export function buildOrderColumns(opts: {
  selected: Set<string>;
  allSelected: boolean;
  someSelected: boolean;
  onToggle: (id: string) => void;
  onToggleAll: () => void;
}): ColumnDef<OrderListItem>[] {
  const { selected, allSelected, someSelected, onToggle, onToggleAll } = opts;
  return [
    {
      id: 'select',
      enableSorting: false,
      meta: { width: ORDER_TABLE_WIDTHS.select },
      header: () => (
        <input
          type="checkbox"
          aria-label="Select all orders on this page"
          checked={allSelected}
          ref={(el) => {
            if (el) el.indeterminate = someSelected && !allSelected;
          }}
          onChange={onToggleAll}
        />
      ),
      cell: ({ row }) => (
        <input
          type="checkbox"
          aria-label={`Select ${row.original.orderNumber}`}
          checked={selected.has(row.original.id)}
          onChange={() => onToggle(row.original.id)}
          onClick={(e) => e.stopPropagation()}
        />
      ),
    },
    {
      id: 'orderNumber',
      accessorKey: 'orderNumber',
      header: 'Order',
      meta: { width: ORDER_TABLE_WIDTHS.orderNumber, className: 'max-w-0' },
      cell: ({ row }) => (
        <div className="min-w-0">
          <Link
            href={`/orders/${row.original.id}`}
            className="block truncate font-semibold text-foreground underline-offset-2 hover:underline"
            onClick={(e) => e.stopPropagation()}
          >
            {row.original.orderNumber}
          </Link>
          <p className="truncate text-xs text-muted-foreground">
            {itemsLabel(row.original)}
            {row.original.channel ? ` · ${row.original.channel}` : ''}
          </p>
        </div>
      ),
    },
    {
      id: 'customer',
      header: 'Customer',
      enableSorting: false,
      meta: { width: ORDER_TABLE_WIDTHS.customer, className: 'max-w-0' },
      cell: ({ row }) => {
        const o = row.original;
        const secondary = customerSecondary(o);
        return (
          <div className="min-w-0" title={[o.customerName, o.customerPhone, o.customerEmail].filter(Boolean).join(' · ')}>
            <p className="truncate font-medium">{o.customerName || '—'}</p>
            {secondary ? <p className="truncate text-xs text-muted-foreground">{secondary}</p> : null}
          </div>
        );
      },
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: 'Order status',
      meta: { width: ORDER_TABLE_WIDTHS.status, className: 'max-w-0' },
      cell: ({ row }) => (
        <div className="min-w-0 space-y-1">
          <OrderStatusBadge status={row.original.status} />
          {row.original.shipment ? (
            <div>
              <ShipmentBadge status={row.original.shipment.status} awbCode={row.original.shipment.awbCode} />
            </div>
          ) : null}
        </div>
      ),
    },
    {
      id: 'payment',
      header: 'Payment',
      enableSorting: false,
      meta: { width: ORDER_TABLE_WIDTHS.payment, className: 'max-w-0' },
      cell: ({ row }) => (
        <PaymentStateBadge
          paymentState={row.original.paymentState}
          paymentMethod={row.original.paymentMethod}
          amount={formatCurrency(row.original.totalAmount)}
        />
      ),
    },
    {
      id: 'totalAmount',
      accessorKey: 'totalAmount',
      header: 'Total',
      meta: { width: ORDER_TABLE_WIDTHS.total, className: 'text-right tabular-nums font-semibold', headerClassName: 'text-right' },
      cell: ({ row }) => formatCurrency(row.original.totalAmount),
    },
    {
      id: 'createdAt',
      accessorKey: 'createdAt',
      header: 'Placed',
      meta: { width: ORDER_TABLE_WIDTHS.createdAt, className: 'max-w-0' },
      cell: ({ row }) => {
        const d = new Date(row.original.createdAt);
        if (Number.isNaN(d.getTime())) return '—';
        return (
          <div className="min-w-0 text-xs">
            <p className="truncate font-medium text-foreground">{format(d, 'dd MMM yyyy')}</p>
            <p className="truncate text-muted-foreground">{format(d, 'hh:mm a')}</p>
          </div>
        );
      },
    },
    {
      id: 'next',
      header: 'Next action',
      enableSorting: false,
      meta: { width: ORDER_TABLE_WIDTHS.next, className: 'max-w-0' },
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center justify-between gap-2">
          <NextActionLabel action={row.original.nextAction} className="min-w-0" />
          <Button variant="outline" size="sm" asChild className="h-7 shrink-0 px-2">
            <Link href={`/orders/${row.original.id}`} onClick={(e) => e.stopPropagation()} aria-label={`Open ${row.original.orderNumber}`}>
              Open
            </Link>
          </Button>
        </div>
      ),
    },
  ];
}
