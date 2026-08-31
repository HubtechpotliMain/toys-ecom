'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import {
  Package,
  Heart,
  Bell,
  Gift,
  RotateCcw,
  LifeBuoy,
  ChevronRight,
  MapPin,
  User,
  Settings,
  Truck,
  LogOut,
} from 'lucide-react';
import { StatCard } from '@repo/ui/stat-card';
import { Avatar, AvatarFallback, AvatarImage } from '@repo/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { ErrorState } from '@repo/ui/empty-state';
import { useDashboard } from '@/hooks/use-dashboard';
import { logoutAction } from '@/app/actions/auth';
import { formatPrice } from '@/lib/format';
import { formatDateTime, cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';
import { AccountCompletionCard } from './AccountCompletionCard';
import { LoadingRows } from '@/components/common/LoadingRows';

type OrderPreviewItem = { productName: string; imageUrl: string | null; productSlug: string | null; quantity: number };

/** Small thumbnail row shown under an order's number/date/total — what was
 * actually ordered, so a customer can recognize the order at a glance
 * instead of every card looking identical (just a number and a total). */
function OrderItemsPreview({ items }: { items?: OrderPreviewItem[] }) {
  if (!items?.length) return null;
  return (
    <div className="mt-2 flex items-center gap-1.5">
      {items.slice(0, 3).map((item, i) =>
        item.imageUrl ? (
          <span key={i} className="relative h-9 w-9 shrink-0 overflow-hidden rounded-md border bg-muted/40">
            <Image
              src={item.imageUrl}
              alt={item.productName}
              fill
              className="object-cover"
              sizes="36px"
              unoptimized={!isOptimizableImageHost(item.imageUrl)}
            />
          </span>
        ) : (
          <span key={i} className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border bg-muted/40">
            <Package className="h-4 w-4 text-muted-foreground" aria-hidden />
          </span>
        ),
      )}
      <p className="min-w-0 truncate text-xs text-muted-foreground">
        {items.map((i) => i.productName).join(', ')}
      </p>
    </div>
  );
}

export function AccountDashboard() {
  const { data: dashboard, isLoading, isError, refetch } = useDashboard();
  const router = useRouter();
  const queryClient = useQueryClient();

  const handleLogout = async () => {
    await logoutAction();
    queryClient.clear();
    router.push('/');
    router.refresh();
  };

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
      {/* ── Mobile — Flipkart-style usability pass ────────────────────────
          Replaces the desktop stat-card grid below (hidden on mobile) with
          an account summary card, a quick-actions tile grid, a prioritized
          orders section, and a sectioned menu. The old layout put four
          finance-app-style stat tiles and a duplicate set of "Track orders /
          Start a return / Loyalty / Settings" buttons above content that
          AccountNav's pill strip already links to — dense and repetitive on
          a narrow screen. */}
      <div className="space-y-5 lg:hidden">
        <MobileAccountSummary
          firstName={dashboard.profile.firstName}
          email={dashboard.profile.email}
          avatarUrl={dashboard.profile.avatarUrl}
          initials={initials}
        />
        <MobileQuickActions
          orderCount={dashboard.stats.orderCount}
          wishlistCount={dashboard.stats.wishlistCount}
          loyaltyPoints={dashboard.stats.loyaltyPoints}
        />
        <MobileOrdersSection orders={dashboard.recentOrders} />
        <MobileAccountMenu unreadNotifications={dashboard.stats.unreadNotifications} onLogout={handleLogout} />
      </div>

      {/* ── Desktop / tablet — unchanged ── */}
      <div className="hidden space-y-8 lg:block">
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
                    className="block rounded-md border p-3 hover:bg-muted/50"
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">#{order.orderNumber}</p>
                        <p className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-medium">{formatPrice(order.totalAmount)}</p>
                        <p className="text-xs capitalize text-muted-foreground">{order.status}</p>
                      </div>
                    </div>
                    <OrderItemsPreview items={order.items} />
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
    </div>
  );
}

/** Avatar + name + email + "Manage your account" entry point. */
function MobileAccountSummary({
  firstName,
  email,
  avatarUrl,
  initials,
}: {
  firstName: string | null;
  email: string;
  avatarUrl: string | null;
  initials?: string;
}) {
  return (
    <Link
      href="/account/profile"
      className="flex items-center gap-4 rounded-xl border bg-card p-4 transition-colors hover:bg-muted/40"
    >
      <Avatar className="h-14 w-14 shrink-0">
        {avatarUrl && <AvatarImage src={avatarUrl} alt="" />}
        <AvatarFallback>{initials}</AvatarFallback>
      </Avatar>
      <div className="min-w-0 flex-1">
        <p className="truncate text-lg font-semibold">Hi, {firstName ?? 'there'}</p>
        <p className="truncate text-sm text-muted-foreground">{email}</p>
        <p className="mt-0.5 text-xs font-medium text-primary">Manage your account</p>
      </div>
      <ChevronRight className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

/** Orders / Wishlist / Loyalty & Offers / Help — large touch targets, no
 * heavy yellow fills (the brief specifically calls out over-using yellow
 * backgrounds on these tiles). */
function MobileQuickActions({
  orderCount,
  wishlistCount,
  loyaltyPoints,
}: {
  orderCount: number;
  wishlistCount: number;
  loyaltyPoints: number;
}) {
  const tiles = [
    { href: '/account/orders', label: 'Orders', sub: `${orderCount}`, icon: Package },
    { href: '/account/wishlist', label: 'Wishlist', sub: `${wishlistCount}`, icon: Heart },
    { href: '/account/loyalty', label: 'Loyalty & Offers', sub: `${loyaltyPoints} pts`, icon: Gift },
    { href: '/account/support', label: 'Help & Support', sub: undefined, icon: LifeBuoy },
  ];

  return (
    <div className="grid grid-cols-2 gap-3">
      {tiles.map((tile) => {
        const Icon = tile.icon;
        return (
          <Link
            key={tile.href}
            href={tile.href}
            className="flex min-h-[84px] flex-col items-start gap-2 rounded-xl border bg-card p-3.5 transition-colors active:bg-muted/60"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-foreground">
              <Icon className="h-[18px] w-[18px]" aria-hidden />
            </span>
            <span className="text-sm font-semibold leading-tight">{tile.label}</span>
            {tile.sub ? <span className="text-xs text-muted-foreground">{tile.sub}</span> : null}
          </Link>
        );
      })}
    </div>
  );
}

/** My Orders, prioritized per the redesign brief — most recent order (with a
 * direct Track Order action) plus a link to the full order history. */
function MobileOrdersSection({
  orders,
}: {
  orders: Array<{
    id: string;
    orderNumber: string;
    createdAt: string;
    totalAmount: string;
    status: string;
    items?: OrderPreviewItem[];
  }>;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-3">
        <CardTitle className="text-base">My Orders</CardTitle>
        <Link href="/account/orders" className="text-sm font-medium text-primary">
          View all
        </Link>
      </CardHeader>
      <CardContent className="space-y-2 pt-0">
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          orders.slice(0, 2).map((order) => (
            <Link
              key={order.id}
              href={`/account/orders/${order.id}`}
              className="block rounded-lg border p-3 active:bg-muted/60"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">#{order.orderNumber}</p>
                  <p className="text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-medium">{formatPrice(order.totalAmount)}</p>
                  <p className="text-xs capitalize text-muted-foreground">{order.status}</p>
                </div>
              </div>
              <OrderItemsPreview items={order.items} />
            </Link>
          ))
        )}
        <Button asChild variant="outline" className="mt-1 w-full gap-2">
          <Link href="/account/orders">
            <Truck className="h-4 w-4" aria-hidden /> Track Order
          </Link>
        </Button>
      </CardContent>
    </Card>
  );
}

/** Sectioned account menu — Shopping / Payments & Offers / Help / Account.
 * Every entry links to a route that already exists (no fabricated features);
 * "Payments" stays out entirely since Khilona doesn't have a wallet/saved-
 * cards feature to point it at. */
function MobileAccountMenu({
  unreadNotifications,
  onLogout,
}: {
  unreadNotifications: number;
  onLogout: () => void;
}) {
  const sections: Array<{
    title: string;
    items: Array<{ href: string; label: string; icon: typeof Package; badge?: number }>;
  }> = [
    {
      title: 'Shopping',
      items: [
        { href: '/account/orders', label: 'My Orders', icon: Package },
        { href: '/account/wishlist', label: 'Wishlist', icon: Heart },
        { href: '/account/addresses', label: 'Saved Addresses', icon: MapPin },
      ],
    },
    {
      title: 'Offers',
      items: [{ href: '/account/loyalty', label: 'Loyalty & Offers', icon: Gift }],
    },
    {
      title: 'Help',
      items: [
        { href: '/account/support', label: 'Help & Support', icon: LifeBuoy },
        {
          href: '/account/notifications',
          label: 'Notifications',
          icon: Bell,
          badge: unreadNotifications > 0 ? unreadNotifications : undefined,
        },
      ],
    },
    {
      title: 'Account',
      items: [
        { href: '/account/profile', label: 'Profile', icon: User },
        { href: '/account/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  return (
    <div className="space-y-4">
      {sections.map((section) => (
        <div key={section.title}>
          <p className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {section.title}
          </p>
          <div className="divide-y overflow-hidden rounded-xl border bg-card">
            {section.items.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className="flex min-h-12 items-center gap-3 px-4 py-3 active:bg-muted/60"
                >
                  <Icon className="h-[18px] w-[18px] shrink-0 text-muted-foreground" aria-hidden />
                  <span className="flex-1 text-sm font-medium">{item.label}</span>
                  {item.badge ? (
                    <span className={cn('rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground')}>
                      {item.badge}
                    </span>
                  ) : null}
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                </Link>
              );
            })}
          </div>
        </div>
      ))}

      <button
        type="button"
        onClick={onLogout}
        className="flex min-h-12 w-full items-center gap-3 rounded-xl border bg-card px-4 py-3 text-left text-destructive active:bg-destructive/10"
      >
        <LogOut className="h-[18px] w-[18px] shrink-0" aria-hidden />
        <span className="flex-1 text-sm font-medium">Log out</span>
      </button>
    </div>
  );
}
