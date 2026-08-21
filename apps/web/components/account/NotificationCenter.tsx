'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import { useNotifications } from '@/hooks/use-notifications';
import { formatDateTime } from '@/lib/utils';
import { LoadingRows } from '@/components/common/LoadingRows';
import { EmptyState } from '@repo/ui/empty-state';
import { BellOff } from 'lucide-react';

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

  if (isLoading && !notifications.length) {
    return <LoadingRows rows={4} />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <Input
          placeholder="Search notifications"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="max-w-sm"
        />
        <Input
          placeholder="Filter by type"
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="max-w-xs"
        />
        {unreadCount > 0 && (
          <Button variant="outline" size="sm" onClick={() => markAllRead()}>
            Mark all read ({unreadCount})
          </Button>
        )}
        {notifications.length > 0 && (
          <Button variant="ghost" size="sm" onClick={() => deleteAll()}>
            Clear all
          </Button>
        )}
      </div>

      {!notifications.length ? (
        <EmptyState title="You're all caught up!" icon={BellOff} />
      ) : (
        <ul className="space-y-3" aria-label="Notifications">
          {notifications.map((n) => (
            <li
              key={n.id}
              className={`rounded-lg border p-4 ${n.isRead ? 'opacity-70' : 'bg-muted/30'}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">{n.type.replace(/_/g, ' ')}</p>
                  <p className="font-medium">{n.title}</p>
                  <p className="text-sm text-muted-foreground">{n.message}</p>
                  <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                </div>
                <div className="flex shrink-0 flex-col gap-2">
                  {!n.isRead && (
                    <Button variant="outline" size="sm" onClick={() => markRead(n.id)}>
                      Mark read
                    </Button>
                  )}
                  {n.linkUrl && (
                    <Button variant="link" size="sm" asChild>
                      <Link href={n.linkUrl}>Open</Link>
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={() => deleteOne(n.id)}>
                    Remove
                  </Button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {hasMore && (
        <Button variant="outline" onClick={() => fetchNextPage()}>
          Load more
        </Button>
      )}
    </div>
  );
}
