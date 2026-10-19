'use client';

import Link from 'next/link';
import { ArrowLeft, Copy, FileText, MoreVertical } from 'lucide-react';
import { Button } from '@repo/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@repo/ui/dropdown-menu';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import type { OrderDetail } from '@/lib/api';
import { OrderStatusBadge, PaymentStateBadge, ShipmentBadge } from './order-badges';
import { Fact } from './order-detail-ui';
import { CopyOrderId, copyText } from './order-row-menu';

export interface ShipmentSummary {
  status: string | null;
  awbCode: string | null;
  courierName: string | null;
  hasLabel: boolean;
}

/**
 * Title block + key facts. Everything an operator asks first — what is it, who
 * is it for, how much, where is it going, who is carrying it — sits in one
 * compact band instead of being spread over five cards.
 */
export function OrderDetailHeader({
  order,
  shipment,
  invoiceLoading,
  onInvoice,
}: {
  order: OrderDetail;
  shipment: ShipmentSummary | null;
  invoiceLoading: boolean;
  onInvoice: () => void;
}) {
  const addr = order.shippingAddress ?? {};
  const place = [addr['city'], [addr['state'], addr['postalCode']].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const isCod = order.paymentMethod === 'cod';
  const itemCount = order.items.length;
  const units = order.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <header className="mb-3">
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <Link
            href="/orders"
            className="mb-1 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
            All orders
          </Link>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
            <h1 className="flex items-center gap-1 font-display text-xl font-bold tracking-tight sm:text-2xl">
              {order.orderNumber}
              <CopyOrderId orderNumber={order.orderNumber} />
            </h1>
            <OrderStatusBadge status={order.status} />
            <PaymentStateBadge paymentState={order.fulfillment?.paymentState} paymentMethod={order.paymentMethod} />
            <ShipmentBadge
              orderStatus={order.status}
              shipment={shipment ? { status: shipment.status, awbCode: shipment.awbCode, hasLabel: shipment.hasLabel } : null}
            />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Placed {formatDateTime(order.createdAt)}
            {order.channel ? ` · ${order.channel[0]!.toUpperCase()}${order.channel.slice(1)}` : ''} · {itemCount} product
            {itemCount === 1 ? '' : 's'}
            {units !== itemCount ? ` · ${units} units` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" loading={invoiceLoading} onClick={onInvoice}>
            <FileText className="mr-1.5 h-4 w-4" aria-hidden />
            Invoice
          </Button>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="icon" variant="outline" className="h-9 w-9 min-w-0" aria-label="More order actions">
                <MoreVertical className="h-4 w-4" aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-52">
              <DropdownMenuItem onSelect={() => void copyText(order.orderNumber, 'Order ID')}>
                <Copy className="mr-2 h-4 w-4" aria-hidden />
                Copy order ID
              </DropdownMenuItem>
              {order.customerPhone ? (
                <DropdownMenuItem onSelect={() => void copyText(order.customerPhone!, 'Phone number')}>
                  <Copy className="mr-2 h-4 w-4" aria-hidden />
                  Copy customer phone
                </DropdownMenuItem>
              ) : null}
              {shipment?.awbCode ? (
                <DropdownMenuItem onSelect={() => void copyText(shipment.awbCode!, 'AWB')}>
                  <Copy className="mr-2 h-4 w-4" aria-hidden />
                  Copy AWB
                </DropdownMenuItem>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 rounded-2xl border border-black/[0.08] bg-card px-4 py-3 shadow-soft md:grid-cols-4">
        <Fact label={isCod ? 'To collect (COD)' : 'Order total'}>
          <span className="text-base tabular-nums">{formatCurrency(order.totalAmount)}</span>
        </Fact>
        <Fact label="Customer">
          <span title={order.customerName}>{order.customerName || '—'}</span>
          {order.customerPhone ? <span className="block truncate text-xs font-normal text-muted-foreground">{order.customerPhone}</span> : null}
        </Fact>
        <Fact label="Ship to">
          <span title={place}>{place || '—'}</span>
        </Fact>
        <Fact label="Courier">
          {shipment?.courierName || shipment?.awbCode ? (
            <>
              <span>{shipment.courierName ?? 'Assigned'}</span>
              {shipment.awbCode ? <span className="block truncate font-mono text-xs font-normal text-muted-foreground">AWB {shipment.awbCode}</span> : null}
            </>
          ) : (
            <span className="font-medium text-muted-foreground">Not booked yet</span>
          )}
        </Fact>
      </dl>
    </header>
  );
}

const SECTIONS = [
  { id: 'items', label: 'Items' },
  { id: 'payment', label: 'Payment' },
  { id: 'package', label: 'Package & courier' },
  { id: 'fulfillment', label: 'Fulfillment' },
  { id: 'timeline', label: 'Timeline' },
] as const;

/** Jump links that stay in view while scrolling a long order. */
export function OrderSectionNav() {
  return (
    <nav
      aria-label="Order sections"
      className="sticky top-0 z-10 -mx-1 mb-3 overflow-x-auto bg-background/90 px-1 py-1.5 backdrop-blur"
    >
      <ul className="flex min-w-max items-center gap-1.5">
        {SECTIONS.map((s) => (
          <li key={s.id}>
            <a
              href={`#${s.id}`}
              onClick={(e) => {
                e.preventDefault();
                document.getElementById(s.id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                history.replaceState(null, '', `#${s.id}`);
              }}
              className="inline-flex h-8 items-center rounded-full border border-black/[0.1] bg-card px-3 text-xs font-semibold text-foreground transition-colors hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              {s.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
