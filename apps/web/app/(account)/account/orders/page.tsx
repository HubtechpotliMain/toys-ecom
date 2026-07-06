import type { OrderSummary } from '@repo/types';
import type { Metadata } from 'next';
import { getAccessToken } from '@/lib/auth-server';
import { orderApi } from '@/lib/api';
import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/common/PageHeader';
import { OrderCard } from '@/components/account/OrderCard';
import { EmptyState } from '@/components/common/EmptyState';

export const metadata: Metadata = {
  title: 'My Orders',
};

export default async function OrdersPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');

  let orders: OrderSummary[] = [];
  try {
    const res = await orderApi.getOrders(token);
    orders = res.data ?? [];
  } catch {
    orders = [];
  }

  return (
    <>
      <PageHeader title="My Orders" description="View and track your orders" />
      {orders.length > 0 ? (
        <div className="space-y-3">
          {orders.map((order) => (
            <OrderCard key={order.id} order={order} />
          ))}
        </div>
      ) : (
        <EmptyState title="No orders yet" description="When you place an order, it will appear here." />
      )}
    </>
  );
}
