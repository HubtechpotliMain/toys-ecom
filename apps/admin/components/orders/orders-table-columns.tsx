'use client';

import Link from 'next/link';
import { format } from 'date-fns';
import { ImageOff } from 'lucide-react';
import type { ColumnDef } from '@tanstack/react-table';
import { cn } from '@repo/ui/utils';
import type { OrderListItem } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import { ORDER_COLUMN_WIDTHS } from '@/app/(dashboard)/orders/order-list-layout';
import { CourierShipmentCell, OrderStatusBadge, PaymentStateBadge } from './order-badges';
import { CopyOrderId, OrderRowMenu } from './order-row-menu';
import { presentNextAction } from './order-status-model';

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

/** Product thumbnail with a "+N" badge when the order has more than one product. */
export function OrderThumb({ order, size = 40 }: { order: OrderListItem; size?: number }) {
  const extra = Math.max(0, (order.itemCount ?? 0) - 1);
  const t = order.thumbnail;
  return (
    <div className="flex items-center gap-1.5">
      <span
        className="flex shrink-0 items-center justify-center overflow-hidden rounded-lg border border-black/[0.08] bg-muted"
        style={{ width: size, height: size }}
        title={t?.productName}
      >
        {t?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- remote CMS/DAM urls, tiny thumbnail
          <img src={t.imageUrl} alt={t.productName} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <ImageOff className="h-4 w-4 text-muted-foreground" aria-label="No image" />
        )}
      </span>
      {extra > 0 ? (
        <span className="rounded-full bg-muted px-1.5 py-0.5 text-[11px] font-semibold text-muted-foreground" title={itemsLabel(order)}>
          +{extra}
        </span>
      ) : null}
    </div>
  );
}

/** The single next step as a button-like link: yellow when work is due, outlined otherwise. */
export function NextActionButton({ order, className }: { order: OrderListItem; className?: string }) {
  const p = presentNextAction(order.nextAction, { status: order.status, shipmentStatus: order.shipment?.status });
  return (
    <Link
      href={`/orders/${order.id}`}
      onClick={(e) => e.stopPropagation()}
      className={cn(
        'inline-flex h-8 max-w-full items-center justify-center truncate rounded-lg px-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        p.exception
          ? 'bg-red-700 text-white hover:bg-red-800'
          : p.actionable
            ? 'bg-primary text-primary-foreground hover:bg-primary/90'
            : 'border border-black/[0.12] bg-card text-foreground hover:bg-muted',
        className,
      )}
    >
      <span className="truncate">{p.label}</span>
    </Link>
  );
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
      meta: { width: ORDER_COLUMN_WIDTHS.select, className: 'px-2', headerClassName: 'px-2' },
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
      meta: { width: ORDER_COLUMN_WIDTHS.orderNumber, className: 'max-w-0 px-2', headerClassName: 'px-2' },
      cell: ({ row }) => (
        <div className="min-w-0">
          <div className="flex min-w-0 items-center gap-0.5">
            <Link
              href={`/orders/${row.original.id}`}
              className="truncate text-xs font-semibold text-foreground underline-offset-2 hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {row.original.orderNumber}
            </Link>
            <CopyOrderId orderNumber={row.original.orderNumber} />
          </div>
          <p className="truncate text-xs text-muted-foreground">
            {row.original.channel ? `${row.original.channel[0]!.toUpperCase()}${row.original.channel.slice(1)} · ` : ''}
            {row.original.itemCount} item{row.original.itemCount === 1 ? '' : 's'}
          </p>
        </div>
      ),
    },
    {
      id: 'customer',
      header: 'Customer',
      enableSorting: false,
      meta: { width: ORDER_COLUMN_WIDTHS.customer, className: 'max-w-0 px-2', headerClassName: 'px-2' },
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
      id: 'items',
      header: 'Items',
      enableSorting: false,
      meta: { width: ORDER_COLUMN_WIDTHS.items, className: 'px-2', headerClassName: 'px-2' },
      cell: ({ row }) => <OrderThumb order={row.original} size={36} />,
    },
    {
      id: 'status',
      accessorKey: 'status',
      header: 'Order status',
      meta: { width: ORDER_COLUMN_WIDTHS.status, className: 'max-w-0 px-2', headerClassName: 'px-2' },
      cell: ({ row }) => <OrderStatusBadge status={row.original.status} />,
    },
    {
      id: 'payment',
      header: 'Payment',
      enableSorting: false,
      meta: { width: ORDER_COLUMN_WIDTHS.payment, className: 'max-w-0 px-2', headerClassName: 'px-2' },
      cell: ({ row }) => (
        <PaymentStateBadge
          paymentState={row.original.paymentState}
          paymentMethod={row.original.paymentMethod}
          amount={formatCurrency(row.original.totalAmount)}
        />
      ),
    },
    {
      id: 'shipment',
      header: 'Shipment',
      enableSorting: false,
      meta: { width: ORDER_COLUMN_WIDTHS.shipment, className: 'max-w-0 px-2', headerClassName: 'px-2' },
      cell: ({ row }) => (
        <CourierShipmentCell orderStatus={row.original.status} shipment={row.original.shipment} courierShipment={row.original.courierShipment} />
      ),
    },
    {
      id: 'totalAmount',
      accessorKey: 'totalAmount',
      header: 'Total',
      meta: { width: ORDER_COLUMN_WIDTHS.total, className: 'px-2 text-right tabular-nums text-[13px] font-bold', headerClassName: 'px-2 text-right' },
      cell: ({ row }) => formatCurrency(row.original.totalAmount),
    },
    {
      id: 'createdAt',
      accessorKey: 'createdAt',
      header: 'Placed on',
      meta: { width: ORDER_COLUMN_WIDTHS.createdAt, className: 'max-w-0 px-2', headerClassName: 'px-2' },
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
      id: 'actions',
      header: 'Next action',
      enableSorting: false,
      meta: { width: ORDER_COLUMN_WIDTHS.actions, className: 'max-w-0 px-2', headerClassName: 'px-2' },
      cell: ({ row }) => (
        <div className="flex min-w-0 items-center gap-1">
          <NextActionButton order={row.original} className="min-w-0 flex-1" />
          <OrderRowMenu order={row.original} />
        </div>
      ),
    },
  ];
}
