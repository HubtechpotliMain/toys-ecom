'use client';

import Link from 'next/link';
import Image from 'next/image';
import dynamic from 'next/dynamic';
import { Package } from 'lucide-react';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { PageHeader } from '@/components/common/PageHeader';
import { EmptyState } from '@/components/common/EmptyState';
import { Badge } from '@repo/ui/badge';
import { formatPrice } from '@/lib/format';
import { formatDateTime } from '@/lib/utils';
import { useOrder } from '@/hooks/use-orders';
import { OrderDetailActions } from '@/components/account/OrderDetailActions';
import { OrderShipmentCard } from '@/components/account/OrderShipmentCard';
import { LoadingRows } from '@/components/common/LoadingRows';
import { Skeleton } from '@repo/ui/skeleton';
import { isOptimizableImageHost } from '@/lib/image-utils';

const OrderTimelineAnimated = dynamic(
  () => import('@/components/account/OrderTimelineAnimated').then((m) => m.OrderTimelineAnimated),
  { loading: () => <Skeleton className="h-24 w-full rounded-friendly" /> },
);

export function OrderDetailClient({ id }: { id: string }) {
  const { data: order, isLoading } = useOrder(id);

  if (isLoading) {
    return <LoadingRows rows={5} />;
  }

  if (!order) {
    return (
      <EmptyState
        title="Order not found"
        description="We couldn't find that order, or it doesn't belong to your account."
      />
    );
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Account', href: '/account' },
          { label: 'Orders', href: '/account/orders' },
          { label: `#${order.orderNumber}` },
        ]}
      />
      <PageHeader title={`Order #${order.orderNumber}`}>
        <Badge className="capitalize">{order.status}</Badge>
      </PageHeader>

      <div className="mb-6">
        <OrderDetailActions order={order} />
      </div>

      <p className="mb-6 text-sm text-muted-foreground">
        Placed on {formatDateTime(order.createdAt)}
      </p>

      <div className="space-y-4">
        {order.items.map((item) => {
          const content = (
            <>
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md bg-muted/40">
                {item.imageUrl ? (
                  <Image src={item.imageUrl} alt={item.productName} fill className="object-cover" sizes="64px" unoptimized={!isOptimizableImageHost(item.imageUrl)} />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-muted-foreground">
                    <Package className="h-6 w-6" aria-hidden />
                  </span>
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{item.productName}</p>
                <p className="text-sm text-muted-foreground break-all">SKU: {item.variantSku}</p>
                <p className="text-sm">Qty: {item.quantity}</p>
              </div>
              <p className="shrink-0 font-semibold">{formatPrice(item.totalPrice)}</p>
            </>
          );

          // productSlug is null if the product has since been deleted from
          // the catalog — the order line item itself still renders fine
          // (productName/SKU are a point-in-time snapshot), it just isn't
          // clickable to a page that no longer exists.
          return item.productSlug ? (
            <Link
              key={item.id}
              href={`/products/${item.productSlug}`}
              className="flex gap-4 rounded-lg border p-4 transition-colors hover:bg-muted/50"
            >
              {content}
            </Link>
          ) : (
            <div key={item.id} className="flex gap-4 rounded-lg border p-4">
              {content}
            </div>
          );
        })}
      </div>

      <div className="mt-8 grid gap-6 md:grid-cols-2">
        <div className="rounded-lg border p-6">
          <h2 className="mb-4 font-semibold">Order timeline</h2>
          <OrderTimelineAnimated
            events={order.statusHistory ?? []}
            currentStatus={order.status}
          />
        </div>
        <div className="space-y-6">
          <OrderShipmentCard orderNumber={order.orderNumber} shipment={order.shipment ?? null} />
          <div className="rounded-lg border p-6">
            <h2 className="mb-4 font-semibold">Order Summary</h2>
            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Subtotal</span>
                <span>{formatPrice(order.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Shipping</span>
                <span>{formatPrice(order.shippingAmount)}</span>
              </div>
              {parseFloat(order.discountAmount) > 0 && (
                <div className="flex justify-between text-success">
                  <span>Discount</span>
                  <span>-{formatPrice(order.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between border-t pt-2 font-semibold">
                <span>Total</span>
                <span>{formatPrice(order.totalAmount)}</span>
              </div>
              {/* GST is already inside Subtotal (every listed price is
                  tax-inclusive) — an informational note, not another line
                  the customer might read as added on top of Total. */}
              {parseFloat(order.taxAmount) > 0 && (
                <p className="text-xs text-muted-foreground">
                  Inclusive of all taxes (GST {formatPrice(order.taxAmount)})
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="mt-6 rounded-lg border p-6">
        <h2 className="mb-2 font-semibold">Shipping Address</h2>
        <p className="text-sm text-muted-foreground">
          {order.shippingAddress.fullName}<br />
          {order.shippingAddress.line1}<br />
          {order.shippingAddress.line2 && <>{order.shippingAddress.line2}<br /></>}
          {order.shippingAddress.city}, {order.shippingAddress.state} {order.shippingAddress.postalCode}
        </p>
      </div>
    </>
  );
}
