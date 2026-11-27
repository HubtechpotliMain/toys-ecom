'use client';

import Link from 'next/link';
import Image from 'next/image';
import { Package, PackageSearch } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { formatPrice, formatStatusLabel, parseMoney } from '@/lib/format';
import { formatDateTime } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';
import { useOrder } from '@/hooks/use-orders';
import { OrderDetailActions } from './OrderDetailActions';
import { OrderShipmentCard } from './OrderShipmentCard';
import { OrderTimeline } from './OrderTimeline';
import { OrderProgress } from './OrderProgress';
import { AccountEmpty, DataRow, PageIntro, Panel, Section } from './ui/primitives';
import { OrderListSkeleton } from './ui/skeletons';
import { StatusPill } from './ui/status';

/**
 * One vertical column at every width. A two-column desktop split was tried
 * and dropped: it put the summary beside the timeline, which means the one
 * question the page answers — "where is my order" — stops being the thing
 * at the top of the screen as soon as the viewport is wide.
 *
 * Order of sections is the order the questions get asked: what state is it
 * in, what can I do about it, what is in it, what did it cost, where is it
 * going, where is it now, what has happened so far.
 */
export function OrderDetailClient({ id }: { id: string }) {
  const { data: order, isLoading } = useOrder(id);

  if (isLoading) {
    return (
      <>
        <PageIntro title="Order" backHref="/account/orders" backLabel="Orders" />
        <OrderListSkeleton rows={2} />
      </>
    );
  }

  if (!order) {
    return (
      <>
        <PageIntro title="Order" backHref="/account/orders" backLabel="Orders" />
        <Panel>
          <AccountEmpty
            icon={PackageSearch}
            title="Order not found"
            description="We couldn't find that order, or it doesn't belong to this account."
            action={
              <Button variant="outline" asChild>
                <Link href="/account/orders">Back to orders</Link>
              </Button>
            }
          />
        </Panel>
      </>
    );
  }

  const hasDiscount = parseFloat(order.discountAmount) > 0;
  const hasTax = parseFloat(order.taxAmount) > 0;
  const codFee = parseMoney(order.codFee ?? '0');
  const isCod = String(order.paymentMethod ?? '').toLowerCase() === 'cod';

  return (
    <>
      <PageIntro title={`Order #${order.orderNumber}`} backHref="/account/orders" backLabel="Orders" />

      <div className="space-y-8">
        {/* The headline fact, and the only filled status chip in the app. */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <StatusPill status={order.status} />
          <p className="text-sm text-muted-foreground">
            Placed on {formatDateTime(order.createdAt)}
          </p>
        </div>

        <OrderDetailActions order={order} />

        <Section title={`Items (${order.items.length})`}>
          <Panel>
            <ul className="divide-y divide-border/70">
              {order.items.map((item) => {
                const body = (
                  <>
                    <span className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-lg border border-border/70 bg-muted/40">
                      {item.imageUrl ? (
                        <Image
                          src={item.imageUrl}
                          alt=""
                          fill
                          className="object-cover"
                          sizes="64px"
                          unoptimized={!isOptimizableImageHost(item.imageUrl)}
                        />
                      ) : (
                        <Package className="h-6 w-6 text-muted-foreground" aria-hidden />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-medium text-foreground">
                        {item.productName}
                      </span>
                      <span className="mt-0.5 block break-all text-xs text-muted-foreground">
                        {item.variantSku}
                      </span>
                      <span className="mt-1 block text-sm text-muted-foreground">
                        Qty {item.quantity}
                      </span>
                    </span>
                    <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                      {formatPrice(item.totalPrice)}
                    </span>
                  </>
                );

                // productSlug is null when the product has since been removed
                // from the catalogue — the line still renders (name and SKU
                // are a point-in-time snapshot), it just isn't a link.
                return (
                  <li key={item.id} className="min-w-0">
                    {item.productSlug ? (
                      <Link
                        href={`/products/${item.productSlug}`}
                        className="flex items-start gap-3 p-4 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spark-500"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-start gap-3 p-4">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
        </Section>

        <Section title="Payment summary">
          <Panel className="px-4 py-2">
            <dl className="divide-y divide-border/70">
              <DataRow label="Subtotal">
                <span className="tabular-nums">{formatPrice(order.subtotal)}</span>
              </DataRow>
              <DataRow label="Delivery">
                <span className="tabular-nums">
                  {parseMoney(order.shippingAmount) === 0 ? 'FREE' : formatPrice(order.shippingAmount)}
                </span>
              </DataRow>
              {codFee > 0 && (
                <DataRow label="Payment handling fee">
                  <span className="tabular-nums">{formatPrice(codFee)}</span>
                </DataRow>
              )}
              {hasDiscount && (
                <DataRow label="Discount">
                  <span className="tabular-nums text-forest-700">
                    −{formatPrice(order.discountAmount)}
                  </span>
                </DataRow>
              )}
              <div className="flex items-baseline justify-between gap-4 py-3">
                <dt className="text-sm font-semibold text-foreground">
                  {/* A COD order is not paid until the courier collects it. */}
                  {isCod && order.paymentStatus !== 'captured' ? 'Total to pay on delivery' : 'Total paid'}
                </dt>
                <dd className="text-base font-semibold tabular-nums text-foreground">
                  {formatPrice(order.totalAmount)}
                </dd>
              </div>
            </dl>
            {/* GST is already inside Subtotal — every listed price is
                tax-inclusive — so this is a note, not a line a customer
                could read as added on top of Total. */}
            {hasTax && (
              <p className="pb-3 text-xs text-muted-foreground">
                Inclusive of all taxes (GST {formatPrice(order.taxAmount)})
              </p>
            )}
            <p className="pb-3 text-xs text-muted-foreground">
              Paid by {formatStatusLabel(order.paymentMethod === 'cod' ? 'Cash on delivery' : order.paymentMethod)}
              {' · '}
              {formatStatusLabel(order.paymentStatus)}
            </p>
          </Panel>
        </Section>

        <Section title="Delivery address">
          <Panel className="p-4">
            <p className="text-sm font-medium text-foreground">{order.shippingAddress.fullName}</p>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {order.shippingAddress.line1}
              {order.shippingAddress.line2 ? `, ${order.shippingAddress.line2}` : ''}
              <br />
              {order.shippingAddress.city}, {order.shippingAddress.state}{' '}
              <span className="tabular-nums">{order.shippingAddress.postalCode}</span>
            </p>
          </Panel>
        </Section>

        <Section title="Tracking">
          {order.tracking ? (
            <Panel className="mb-3 p-4">
              <OrderProgress tracking={order.tracking} />
            </Panel>
          ) : null}
          <OrderShipmentCard orderNumber={order.orderNumber} shipment={order.shipment ?? null} tracking={order.tracking ?? null} />
        </Section>

        <Section title="Order timeline">
          <Panel className="p-4">
            <OrderTimeline events={order.statusHistory ?? []} currentStatus={order.status} shipmentEvents={order.shipment?.events ?? null} />
          </Panel>
        </Section>
      </div>
    </>
  );
}
