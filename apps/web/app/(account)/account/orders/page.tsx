import type { Metadata } from 'next';
import { OrdersPageClient } from '@/components/account/OrdersPageClient';

export const metadata: Metadata = {
  title: 'My Orders',
};

export default function OrdersPage() {
  return <OrdersPageClient />;
}
