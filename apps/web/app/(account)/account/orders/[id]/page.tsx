import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { orderApi } from '@/lib/api';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { PageHeader } from '@/components/common/PageHeader';
import { Badge } from '@repo/ui/badge';
import { formatPrice } from '@/lib/format';
import { formatDateTime } from '@/lib/utils';
import Image from 'next/image';

interface OrderDetailPageProps {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: OrderDetailPageProps): Promise<Metadata> {
  const { id } = await params;
  return { title: `Order ${id.slice(0, 8)}` };
}

export default async function OrderDetailPage({ params }: OrderDetailPageProps) {
  const token = await getAccessToken();
  if (!token) redirect('/login');

  const { id } = await params;

  let order;
  try {
    const res = await orderApi.getOrder(id, token);
    order = res.data;
  } catch {
    notFound();
  }

  if (!order) notFound();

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
        <Badge>{order.status}</Badge>
      </PageHeader>

      <p className="mb-6 text-sm text-muted-foreground">
        Placed on {formatDateTime(order.createdAt)}
      </p>

      <div className="space-y-4">
        {order.items.map((item) => (
          <div key={item.id} className="flex gap-4 rounded-lg border p-4">
            {item.imageUrl && (
              <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md">
                <Image src={item.imageUrl} alt={item.productName} fill className="object-cover" sizes="64px" />
              </div>
            )}
            <div className="flex-1">
              <p className="font-medium">{item.productName}</p>
              <p className="text-sm text-muted-foreground">SKU: {item.variantSku}</p>
              <p className="text-sm">Qty: {item.quantity}</p>
            </div>
            <p className="font-semibold">{formatPrice(item.totalPrice)}</p>
          </div>
        ))}
      </div>

      <div className="mt-8 rounded-lg border p-6">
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
          <div className="flex justify-between">
            <span className="text-muted-foreground">Tax</span>
            <span>{formatPrice(order.taxAmount)}</span>
          </div>
          {parseFloat(order.discountAmount) > 0 && (
            <div className="flex justify-between text-green-600">
              <span>Discount</span>
              <span>-{formatPrice(order.discountAmount)}</span>
            </div>
          )}
          <div className="flex justify-between border-t pt-2 font-semibold">
            <span>Total</span>
            <span>{formatPrice(order.totalAmount)}</span>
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
