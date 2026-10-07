'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  ChevronRight,
  Gift,
  Heart,
  LifeBuoy,
  LogOut,
  MapPin,
  Package,
  PackageOpen,
  RotateCcw,
  Settings,
  Shield,
  Star,
  User,
} from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@repo/ui/avatar';
import { Button } from '@repo/ui/button';
import { useDashboard } from '@/hooks/use-dashboard';
import { formatDateTime } from '@/lib/utils';
import {
  AccountEmpty,
  InlineError,
  Panel,
  RowLink,
  RowList,
  Section,
} from './ui/primitives';
import { DashboardSkeleton } from './ui/skeletons';
import { OrderRow } from './OrderRow';

/**
 * The mobile account home — and the same component at every width, because
 * the thing a customer comes here to do (find an order) does not change with
 * the viewport. What changes is only how much horizontal room the rows get.
 *
 * Deliberately NOT a dashboard. There is no grid of statistic tiles: a count
 * is only interesting attached to the thing it counts, so every number lives
 * on the row that navigates to it ("Wishlist … 4 ›"). What leads the page is
 * the customer's two most recent orders, in full, because that is the answer
 * to the question that brought them.
 */
export function AccountDashboard() {
  const router = useRouter();
  const { data: dashboard, isLoading, isError, refetch } = useDashboard();

  const handleLogout = async () => {
    await import('@/app/actions/auth').then((m) => m.logoutAction());
    router.push('/login');
    router.refresh();
  };

  if (isLoading && !dashboard) return <DashboardSkeleton />;

  if (isError) {
    return (
      <InlineError message="We couldn't load your account right now.">
        <button
          type="button"
          onClick={() => refetch()}
          className="shrink-0 font-semibold underline underline-offset-2"
        >
          Try again
        </button>
      </InlineError>
    );
  }

  if (!dashboard) return null;

  const { profile, stats, recentOrders, recentNotifications, accountCompletion } = dashboard;

  const initials =
    [profile.firstName?.[0], profile.lastName?.[0]].filter(Boolean).join('').toUpperCase() ||
    profile.email?.[0]?.toUpperCase() ||
    '';

  // No invented greeting: if the backend has no name on file this stays the
  // neutral "Hi there", and the prompt to add one is the completion strip
  // below rather than a fake first name.
  const displayName = profile.firstName
    ? `${profile.firstName}${profile.lastName ? ` ${profile.lastName}` : ''}`
    : null;

  const count = (n: number) => (n > 0 ? String(n) : undefined);

  return (
    <div className="space-y-8">
      {/*
        Identity — one row, never a banner. The whole row is the link to the
        profile rather than a small "Manage profile" anchor beside it: a
        20px-tall text link is well under the 44px touch guidance, and here
        the obvious target is the person's own name and picture.
      */}
      <Link
        href="/account/profile"
        className="-mx-2 flex items-center gap-3 rounded-xl px-2 py-1.5 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
      >
        <Avatar className="h-12 w-12 shrink-0">
          {profile.avatarUrl && <AvatarImage src={profile.avatarUrl} alt="" />}
          <AvatarFallback className="text-sm font-semibold">{initials}</AvatarFallback>
        </Avatar>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold leading-tight tracking-tight text-foreground">
            {displayName ? `Hi, ${displayName}` : 'Hi there'}
          </span>
          <span className="mt-0.5 block text-sm font-medium text-muted-foreground">
            Manage profile
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" aria-hidden />
      </Link>

      {/*
        Account completion — a progress rule and a link, nothing more.
        The previous card drew a four-item checklist with ticks derived from
        `Math.round(completion / 100 * 4)`. The API computes the percentage
        over FIVE fields (first name, last name, phone, avatar, saved
        address) and never says which ones are missing, so those ticks were
        invented. Showing the real number and sending the customer to the
        profile is the honest version of the same nudge.
      */}
      {accountCompletion < 100 && (
        <Link
          href="/account/profile"
          className="block rounded-xl bg-spark-500/10 px-4 py-3 transition-colors hover:bg-spark-500/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
        >
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-semibold text-foreground">Finish setting up your account</span>
            <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
              {accountCompletion}%
            </span>
          </span>
          <span
            className="mt-2 block h-1 w-full overflow-hidden rounded-full bg-foreground/10"
            role="progressbar"
            aria-valuenow={accountCompletion}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Account completion"
          >
            <span
              className="block h-full rounded-full bg-spark-500"
              style={{ width: `${accountCompletion}%` }}
            />
          </span>
        </Link>
      )}

      {/* Orders lead. Everything else on this page is navigation. */}
      <Section
        title="Recent orders"
        actionLabel={stats.orderCount > 0 ? `All ${stats.orderCount}` : undefined}
        actionHref={stats.orderCount > 0 ? '/account/orders' : undefined}
      >
        <Panel>
          {recentOrders.length === 0 ? (
            <AccountEmpty
              icon={PackageOpen}
              title="No orders yet"
              description="Your next favourite toy could be the first one here."
              action={
                <Button asChild>
                  <Link href="/products">Start shopping</Link>
                </Button>
              }
            />
          ) : (
            <RowList>
              {recentOrders.slice(0, 3).map((order) => (
                <OrderRow
                  key={order.id}
                  order={{
                    id: order.id,
                    orderNumber: order.orderNumber,
                    status: order.status,
                    totalAmount: order.totalAmount,
                    createdAt: order.createdAt,
                    items: order.items ?? [],
                  }}
                />
              ))}
            </RowList>
          )}
        </Panel>
      </Section>

      <Section title="Shopping" quiet>
        <Panel>
          <RowList>
            <RowLink href="/account/orders" label="My orders" icon={Package} meta={count(stats.orderCount)} />
            <RowLink href="/account/wishlist" label="Wishlist" icon={Heart} meta={count(stats.wishlistCount)} />
            <RowLink href="/account/returns" label="Returns" icon={RotateCcw} meta={count(stats.returnCount)} />
            <RowLink href="/account/addresses" label="Addresses" icon={MapPin} />
            <RowLink href="/account/reviews" label="My reviews" icon={Star} />
          </RowList>
        </Panel>
      </Section>

      <Section title="Rewards" quiet>
        <Panel>
          <RowList>
            <RowLink
              href="/account/loyalty"
              label="Loyalty & offers"
              icon={Gift}
              sublabel={
                // The API returns the tier lowercase ("member"); it reads as
                // a label here, not as prose.
                stats.loyaltyTier
                  ? `${stats.loyaltyTier.charAt(0).toUpperCase()}${stats.loyaltyTier.slice(1)} tier`
                  : null
              }
              meta={`${stats.loyaltyPoints} pts`}
            />
          </RowList>
        </Panel>
      </Section>

      {recentNotifications.length > 0 && (
        <Section title="Notifications" actionLabel="See all" actionHref="/account/notifications">
          <Panel>
            <ul className="divide-y divide-border/70">
              {recentNotifications.slice(0, 3).map((n) => {
                const body = (
                  <>
                    <span className="flex items-start gap-2">
                      {!n.isRead && (
                        <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-spark-500" aria-hidden />
                      )}
                      <span
                        className={
                          n.isRead
                            ? 'min-w-0 flex-1 truncate text-sm text-foreground'
                            : 'min-w-0 flex-1 truncate text-sm font-semibold text-foreground'
                        }
                      >
                        {n.title}
                        {!n.isRead && <span className="sr-only"> (unread)</span>}
                      </span>
                    </span>
                    <span className="mt-0.5 block line-clamp-2 pl-3.5 text-xs text-muted-foreground">
                      {n.message}
                    </span>
                    <span className="mt-1 block pl-3.5 text-xs text-muted-foreground">
                      {formatDateTime(n.createdAt)}
                    </span>
                  </>
                );
                return (
                  <li key={n.id} className="min-w-0">
                    {n.linkUrl ? (
                      <Link
                        href={n.linkUrl}
                        className="block px-4 py-3 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spark-500"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="px-4 py-3">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </Panel>
        </Section>
      )}

      <Section title="Support" quiet>
        <Panel>
          <RowList>
            <RowLink href="/account/support" label="Help & support" icon={LifeBuoy} />
          </RowList>
        </Panel>
      </Section>

      <Section title="Account" quiet>
        <Panel>
          <RowList>
            <RowLink href="/account/profile" label="Profile" icon={User} />
            <RowLink
              href="/account/notifications"
              label="Notifications"
              icon={Bell}
              meta={count(stats.unreadNotifications)}
            />
            <RowLink href="/account/security" label="Security" icon={Shield} />
            <RowLink href="/account/settings" label="Settings" icon={Settings} />
          </RowList>
        </Panel>
      </Section>

      {/* Mobile only — desktop signs out from the persistent sidebar. */}
      <Button variant="outline" className="w-full justify-center gap-2 lg:hidden" onClick={handleLogout}>
        <LogOut className="h-4 w-4" aria-hidden />
        Sign out
      </Button>
    </div>
  );
}
