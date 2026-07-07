import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { OrdersPageClient } from '@/components/account/OrdersPageClient';

export const metadata: Metadata = {
  title: 'My Orders',
};

export default async function OrdersPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');
  return <OrdersPageClient />;
}
