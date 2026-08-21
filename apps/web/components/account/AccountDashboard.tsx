'use client';

import Link from 'next/link';
import { Package, Heart, Bell, Gift, RotateCcw } from 'lucide-react';
import { StatCard } from '@repo/ui/stat-card';
import { Avatar, AvatarFallback, AvatarImage } from '@repo/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { ErrorState } from '@repo/ui/empty-state';
import { useDashboard } from '@/hooks/use-dashboard';
import { formatPrice } from '@/lib/format';
import { formatDateTime } from '@/lib/utils';
import { AccountCompletionCard } from './AccountCompletionCard';
import { LoadingRows } from '@/components/common/LoadingRows';

export function AccountDashboard() {
  const { data: dashboard, isLoading, isError, refetch } = useDashboard();

  if (isLoading && !dashboard) {
    return <LoadingRows rows={4} />;
  }

  if (isError) {
    return <ErrorState message="We couldn't load your account right now." onRetry={() => refetch()} />;
  }

  if (!dashboard) return null;

  const initials = [dashboard.profile.firstName?.[0], dashboard.profile.lastName?.[0]]
    .filter(Boolean)
    .join('')
    .toUpperCase() || dashboard.profile.email[0]?.toUpperCase();

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar className="h-16 w-16">
          {dashboard.profile.avatarUrl && <AvatarImage src={dashboard.profile.avatarUrl} alt="" />}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div>
          <h2 className="text-2xl font-semibold">
            Welcome back, {dashboard.profile.firstName ?? 'there'}!
          </h2>
          <p className="text-muted-foreground">{dashboard.profile.email}</p>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard title="Orders" value={dashboard.stats.orderCount} icon={Package} loading={isLoading} />
        <StatCard title="Wishlist" value={dashboard.stats.wishlistCount} icon={Heart} loading={isLoading} />
        <StatCard
          title="Loyalty points"
          value={dashboard.stats.loyaltyPoints}
          description={dashboard.stats.loyaltyTier}
          icon={Gift}
          loading={isLoading}
        />
        <StatCard title="Returns" value={dashboard.stats.returnCount} icon={RotateCcw} loading={isLoading} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <AccountCompletionCard completion={dashboard.accountCompletion} className="lg:col-span-1" />

        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Recent orders</CardTitle>
            <Button variant="link" asChild className="px-0">
              <Link href="/account/orders">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {dashboard.recentOrders.length === 0 ? (
              <p className="text-sm text-muted-foreground">No orders yet.</p>
            ) : (
              dashboard.recentOrders.map((order) => (
                <Link
                  key={order.id}
                  href={`/account/orders/${order.id}`}
                  className="flex items-center justify-between rounded-md border p-3 hover:bg-muted/50"
                >
                  <div>
                    <p className="font-medium">#{order.orderNumber}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-medium">{formatPrice(order.totalAmount)}</p>
                    <p className="text-xs capitalize text-muted-foreground">{order.status}</p>
                  </div>
                </Link>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-4 w-4" />
            Notifications
            {dashboard.stats.unreadNotifications > 0 && (
              <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                {dashboard.stats.unreadNotifications}
              </span>
            )}
          </CardTitle>
          <Button variant="link" asChild className="px-0">
            <Link href="/account/notifications">View all</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-3">
          {dashboard.recentNotifications.length === 0 ? (
            <p className="text-sm text-muted-foreground">You&apos;re all caught up.</p>
          ) : (
            dashboard.recentNotifications.map((n) => (
              <div key={n.id} className={n.isRead ? 'opacity-70' : ''}>
                <p className="text-sm font-medium">{n.title}</p>
                <p className="text-xs text-muted-foreground">{n.message}</p>
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline"><Link href="/account/orders">Track orders</Link></Button>
        <Button asChild variant="outline"><Link href="/account/returns">Start a return</Link></Button>
        <Button asChild variant="outline"><Link href="/account/loyalty">Loyalty</Link></Button>
        <Button asChild variant="outline"><Link href="/account/settings">Settings</Link></Button>
      </div>
    </div>
  );
}
