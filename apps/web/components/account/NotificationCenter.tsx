'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BellOff,
  CheckCheck,
  CreditCard,
  Gift,
  Package,
  Search,
  Shield,
  Sparkles,
  Truck,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { NOTIFICATION_TYPES } from '@repo/types';
import { Button } from '@repo/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@repo/ui/select';
import { useNotifications } from '@/hooks/use-notifications';
import { formatStatusLabel } from '@/lib/format';
import { AccountEmpty, Panel } from './ui/primitives';
import { RowListSkeleton } from './ui/skeletons';

/**
 * Type → icon. Families, not twenty distinct glyphs: a customer reads
 * "parcel", "money", "gift", "shield" at a glance and the exact type is in
 * the text underneath. Anything unlisted falls back to the parcel.
 */
const TYPE_ICON: Record<string, LucideIcon> = {
  order_confirmed: Package,
  order_packed: Package,
  order_shipped: Truck,
  out_for_delivery: Truck,
  delivered: Truck,
  return_approved: Package,
  payment_success: CreditCard,
  payment_failed: CreditCard,
  refund_processed: CreditCard,
  refund_completed: CreditCard,
  price_drop: Sparkles,
  back_in_stock: Sparkles,
  wishlist_reminder: Sparkles,
  coupon_received: Gift,
  offer: Gift,
  festival_offer: Gift,
  new_feature: Sparkles,
  account_security: Shield,
  password_changed: Shield,
};

/**
 * Day buckets, computed in the browser's own timezone from `createdAt`.
 * Nothing is derived that the payload does not already carry — this only
 * decides which heading a notification sits under.
 */
function dayBucket(iso: string): string {
  const then = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const t = then.getTime();
  if (t >= startOfToday) return 'Today';
  if (t >= startOfToday - 86_400_000) return 'Yesterday';
  if (t >= startOfToday - 7 * 86_400_000) return 'This week';
  return 'Earlier';
}

function timeLabel(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function NotificationCenter() {
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');
  const {
    notifications,
    markRead,
    markAllRead,
    deleteOne,
    deleteAll,
    isLoading,
    fetchNextPage,
    hasMore,
    unreadCount,
  } = useNotifications({ type: typeFilter || undefined, search: search || undefined });

  const groups = useMemo(() => {
    const out: Array<{ label: string; items: typeof notifications }> = [];
    for (const n of notifications) {
      const label = dayBucket(n.createdAt);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(n);
      else out.push({ label, items: [n] });
    }
    return out;
  }, [notifications]);

  const isFiltered = Boolean(search || typeFilter);

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="relative min-w-0 flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search notifications"
            aria-label="Search notifications"
            className="h-11 w-full rounded-lg border border-border/70 bg-card pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
          />
        </div>
        {/*
          Was a free-text "Filter by type" box, which only worked if you
          already knew the internal slug (`out_for_delivery`). Same API
          parameter, same values — now pickable.
        */}
        <Select
          value={typeFilter || 'all'}
          onValueChange={(v) => setTypeFilter(v === 'all' ? '' : v)}
        >
          <SelectTrigger className="h-11 sm:w-52" aria-label="Filter notifications by type">
            <SelectValue placeholder="All types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All types</SelectItem>
            {NOTIFICATION_TYPES.map((t) => (
              <SelectItem key={t} value={t}>
                {formatStatusLabel(t)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {(unreadCount > 0 || notifications.length > 0) && (
        <div className="-mx-2 flex flex-wrap items-center">
          {unreadCount > 0 && (
            <Button variant="ghost" size="sm" onClick={() => markAllRead()} className="gap-1.5">
              <CheckCheck className="h-4 w-4" aria-hidden />
              Mark all read ({unreadCount})
            </Button>
          )}
          {notifications.length > 0 && (
            <Button variant="ghost" size="sm" onClick={() => deleteAll()}>
              Clear all
            </Button>
          )}
        </div>
      )}

      {isLoading && !notifications.length ? (
        <RowListSkeleton rows={4} />
      ) : !notifications.length ? (
        <Panel>
          <AccountEmpty
            icon={BellOff}
            title={isFiltered ? 'Nothing matches' : "You're all caught up"}
            description={
              isFiltered
                ? 'Try a different search or type.'
                : 'Order and delivery updates will show up here.'
            }
          />
        </Panel>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => (
            <section key={group.label}>
              <h2 className="mb-2 text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {group.label}
              </h2>
              <Panel>
                <ul className="divide-y divide-border/70">
                  {group.items.map((n) => {
                    const Icon = TYPE_ICON[n.type] ?? Package;
                    return (
                      <li
                        key={n.id}
                        className={
                          // Unread is a tint plus a weight change plus a
                          // marker dot — three signals, so it survives
                          // greyscale and colour-blindness alike.
                          n.isRead ? 'flex min-w-0 gap-3 px-4 py-3.5' : 'flex min-w-0 gap-3 bg-spark-500/[0.07] px-4 py-3.5'
                        }
                      >
                        <span className="relative mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground">
                          <Icon className="h-4 w-4" aria-hidden />
                          {!n.isRead && (
                            <span
                              className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-spark-500 ring-2 ring-card"
                              aria-hidden
                            />
                          )}
                        </span>

                        <div className="min-w-0 flex-1">
                          <p
                            className={
                              n.isRead
                                ? 'text-sm text-foreground'
                                : 'text-sm font-semibold text-foreground'
                            }
                          >
                            {n.title}
                            {!n.isRead && <span className="sr-only"> (unread)</span>}
                          </p>
                          <p className="mt-0.5 text-sm text-muted-foreground">{n.message}</p>
                          <p className="mt-1 text-xs text-muted-foreground">{timeLabel(n.createdAt)}</p>

                          <div className="-mx-2 mt-1 flex flex-wrap items-center">
                            {n.linkUrl && (
                              <Button variant="ghost" size="sm" asChild>
                                <Link href={n.linkUrl}>Open</Link>
                              </Button>
                            )}
                            {!n.isRead && (
                              <Button variant="ghost" size="sm" onClick={() => markRead(n.id)}>
                                Mark read
                              </Button>
                            )}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => deleteOne(n.id)}
                          aria-label={`Remove notification: ${n.title}`}
                          className="grid h-11 w-11 shrink-0 place-items-center self-start rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
                        >
                          <X className="h-4 w-4" aria-hidden />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Panel>
            </section>
          ))}
        </div>
      )}

      {hasMore && (
        <div className="flex justify-center">
          <Button variant="outline" onClick={() => fetchNextPage()}>
            Load more
          </Button>
        </div>
      )}
    </div>
  );
}
