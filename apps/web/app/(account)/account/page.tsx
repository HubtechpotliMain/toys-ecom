import type { OrderSummary } from '@repo/types';
import type { Metadata } from 'next';
import Link from 'next/link';
import { Package, MapPin, Heart } from 'lucide-react';
import { Card, CardContent } from '@repo/ui/card';
import { PageHeader } from '@/components/common/PageHeader';
import { getAccessToken } from '@/lib/auth-server';
import { accountApi, orderApi } from '@/lib/api';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'My Account',
};

const QUICK_LINKS = [
  { href: '/account/orders', label: 'Orders', icon: Package, description: 'View order history' },
  { href: '/account/addresses', label: 'Addresses', icon: MapPin, description: 'Manage shipping addresses' },
  { href: '/account/wishlist', label: 'Wishlist', icon: Heart, description: 'Saved items' },
];

export default async function AccountPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');

  let profile = null;
  let recentOrders: OrderSummary[] = [];
  try {
    const [profileRes, ordersRes] = await Promise.all([
      accountApi.getProfile(token),
      orderApi.getOrders(token),
    ]);
    profile = profileRes.data;
    recentOrders = (ordersRes.data ?? []).slice(0, 3);
  } catch {
    // API unavailable
  }

  return (
    <>
      <PageHeader
        title={`Hello, ${profile?.firstName ?? 'there'}!`}
        description="Manage your account, orders, and preferences"
      />
      <div className="grid gap-4 sm:grid-cols-3">
        {QUICK_LINKS.map((link) => {
          const Icon = link.icon;
          return (
            <Link key={link.href} href={link.href}>
              <Card className="transition-shadow hover:shadow-md">
                <CardContent className="flex items-center gap-4 p-4">
                  <div className="rounded-full bg-primary/10 p-3">
                    <Icon className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <p className="font-medium">{link.label}</p>
                    <p className="text-sm text-muted-foreground">{link.description}</p>
                  </div>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </div>
      {recentOrders.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-4 text-lg font-semibold">Recent Orders</h2>
          <div className="space-y-3">
            {recentOrders.map((order) => (
              <Link
                key={order.id}
                href={`/account/orders/${order.id}`}
                className="flex items-center justify-between rounded-lg border p-4 hover:bg-muted/50"
              >
                <span className="font-medium">#{order.orderNumber}</span>
                <span className="text-sm text-muted-foreground capitalize">{order.status}</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
