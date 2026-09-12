'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Package,
  Heart,
  Bell,
  Gift,
  RotateCcw,
  MapPin,
  LifeBuoy,
  Shield,
  Settings,
  User,
  ChevronRight,
  LogOut,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { StatCard } from '@repo/ui/stat-card';
import { Avatar, AvatarFallback, AvatarImage } from '@repo/ui/avatar';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { Button } from '@repo/ui/button';
import { ErrorState } from '@repo/ui/empty-state';
import { useDashboard } from '@/hooks/use-dashboard';
import { formatPrice } from '@/lib/format';
import { formatDateTime } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { AccountCompletionCard } from './AccountCompletionCard';
import { LoadingRows } from '@/components/common/LoadingRows';

/** Neutral status tone map — no rainbow badges, just legible state. */
function statusTone(status: string): string {
  const s = status.toLowerCase();
  if (['delivered', 'completed'].includes(s)) return 'text-forest-600';
  if (['cancelled', 'failed', 'refunded'].includes(s)) return 'text-ember-600';
  if (['pending', 'processing', 'confirmed'].includes(s)) return 'text-joy-700';
  return 'text-muted-foreground';
}

interface QuickLink {
  href: string;
  label: string;
  icon: LucideIcon;
  meta?: string;
}

interface QuickLinkGroup {
  title: string;
  items: QuickLink[];
}

export function AccountDashboard() {
  const router = useRouter();
  const { data: dashboard, isLoading, isError, refetch } = useDashboard();

  const handleLogout = async () => {
    await import('@/app/actions/auth').then((m) => m.logoutAction());
    router.push('/login');
    router.refresh();
  };

  if (isLoading && !dashboard) {
    return <LoadingRows rows={4} />;
  }

  if (isError) {
    return <ErrorState message="We couldn't load your account right now." onRetry={() => refetch()} />;
  }

  if (!dashboard) return null;

  const { profile, stats, recentOrders, recentNotifications, accountCompletion } = dashboard;

  const initials =
    [profile.firstName?.[0], profile.lastName?.[0]].filter(Boolean).join('').toUpperCase() ||
    profile.email?.[0]?.toUpperCase() ||
    '';

  const displayName = profile.firstName
    ? `${profile.firstName}${profile.lastName ? ` ${profile.lastName}` : ''}`
    : 'there';

  const groups: QuickLinkGroup[] = [
    {
      title: 'Shopping',
      items: [
        { href: '/account/orders', label: 'My orders', icon: Package, meta: stats.orderCount ? String(stats.orderCount) : undefined },
        { href: '/account/wishlist', label: 'Wishlist', icon: Heart, meta: stats.wishlistCount ? String(stats.wishlistCount) : undefined },
        { href: '/account/returns', label: 'Returns', icon: RotateCcw, meta: stats.returnCount ? String(stats.returnCount) : undefined },
        { href: '/account/addresses', label: 'Addresses', icon: MapPin },
      ],
    },
    {
      title: 'Offers & rewards',
      items: [
        { href: '/account/loyalty', label: 'Loyalty & offers', icon: Gift, meta: stats.loyaltyPoints ? `${stats.loyaltyPoints} pts` : undefined },
      ],
    },
    {
      title: 'Support',
      items: [{ href: '/account/support', label: 'Help & support', icon: LifeBuoy }],
    },
    {
      title: 'Account',
      items: [
        { href: '/account/profile', label: 'Profile', icon: User },
        { href: '/account/security', label: 'Security', icon: Shield },
        { href: '/account/settings', label: 'Settings', icon: Settings },
      ],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Compact profile — never dominates the mobile viewport */}
      <div className="flex items-center gap-3">
        <Avatar className="h-12 w-12 shrink-0">
          {profile.avatarUrl && <AvatarImage src={profile.avatarUrl} alt="" />}
          <AvatarFallback>{initials}</AvatarFallback>
        </Avatar>
        <div className="min-w-0">
          <h2 className="truncate text-lg font-semibold leading-tight">Hi, {displayName}</h2>
          <p className="truncate text-sm text-muted-foreground">{profile.email}</p>
        </div>
        <Button asChild variant="ghost" size="sm" className="ml-auto shrink-0">
          <Link href="/account/profile">Manage</Link>
        </Button>
      </div>

      {/* Stats — 2×2 on phones, 4-up on desktop. Compact, not full-width stacks. */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard title="Orders" value={stats.orderCount} icon={Package} loading={isLoading} />
        <StatCard title="Wishlist" value={stats.wishlistCount} icon={Heart} loading={isLoading} />
        <StatCard
          title="Loyalty"
          value={stats.loyaltyPoints}
          description={stats.loyaltyTier}
          icon={Gift}
          loading={isLoading}
        />
        <StatCard title="Returns" value={stats.returnCount} icon={RotateCcw} loading={isLoading} />
      </div>

      {accountCompletion < 100 && <AccountCompletionCard completion={accountCompletion} />}

      {/* Recent orders — the primary reason people open this page, so it leads. */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
          <CardTitle className="text-base">Recent orders</CardTitle>
          <Button variant="link" asChild className="h-auto px-0">
            <Link href="/account/orders">View all</Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-2">
          {recentOrders.length === 0 ? (
            <div className="py-4 text-center">
              <p className="text-sm text-muted-foreground">No orders yet.</p>
              <Button asChild variant="outline" size="sm" className="mt-3">
                <Link href="/">Start shopping</Link>
              </Button>
            </div>
          ) : (
            recentOrders.map((order) => (
              <Link
                key={order.id}
                href={`/account/orders/${order.id}`}
                className="flex items-center gap-3 rounded-md border p-3 transition-colors hover:bg-muted/50"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
                  <Package className="h-4 w-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">#{order.orderNumber}</p>
                  <p className="truncate text-xs text-muted-foreground">{formatDateTime(order.createdAt)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-semibold tabular-nums">{formatPrice(order.totalAmount)}</p>
                  <p className={cn('text-xs capitalize', statusTone(order.status))}>{order.status}</p>
                </div>
                <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            ))
          )}
        </CardContent>
      </Card>

      {/* Grouped quick links — plain rows, not decorative card spam. */}
      <div className="space-y-5">
        {groups.map((group) => (
          <div key={group.title}>
            <h3 className="mb-1.5 px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {group.title}
            </h3>
            <div className="overflow-hidden rounded-lg border">
              {group.items.map((item, i) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      'flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50',
                      i > 0 && 'border-t',
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{item.label}</span>
                    {item.meta && (
                      <span className="shrink-0 text-xs font-medium text-muted-foreground">{item.meta}</span>
                    )}
                    <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden />
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </div>

      {/* Notifications — compact, only when there is something to show. */}
      {recentNotifications.length > 0 && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0">
            <CardTitle className="flex items-center gap-2 text-base">
              <Bell className="h-4 w-4" />
              Notifications
              {stats.unreadNotifications > 0 && (
                <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">
                  {stats.unreadNotifications}
                </span>
              )}
            </CardTitle>
            <Button variant="link" asChild className="h-auto px-0">
              <Link href="/account/notifications">View all</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {recentNotifications.map((n) => (
              <div key={n.id} className={n.isRead ? 'opacity-70' : ''}>
                <p className="text-sm font-medium">{n.title}</p>
                <p className="line-clamp-2 text-xs text-muted-foreground">{n.message}</p>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Sign out — mobile only; desktop has it in the persistent sidebar. */}
      <Button
        variant="outline"
        className="w-full justify-center gap-2 lg:hidden"
        onClick={handleLogout}
      >
        <LogOut className="h-4 w-4" />
        Sign out
      </Button>
    </div>
  );
}
