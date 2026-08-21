'use client';

import Link from 'next/link';
import { Bell } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Sheet, SheetContent, SheetHeader, SheetTitle } from '@repo/ui/sheet';
import { EmptyStateIllustrated } from '@repo/ui/patterns/empty-state-illustrated';
import { useNotificationUI } from '@/stores/notification-store';
import { useNotifications } from '@/hooks/use-notifications';
import { formatDateTime } from '@/lib/utils';
import { LoadingRows } from '@/components/common/LoadingRows';

function groupLabel(dateStr: string) {
  const d = new Date(dateStr);
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diff = (start.getTime() - day.getTime()) / 86400000;
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return 'Earlier';
}

export function NotificationDrawer() {
  const { isOpen, closeNotifications } = useNotificationUI();
  const {
    notifications,
    unreadCount,
    isLoading,
    markRead,
    markAllRead,
    deleteOne,
    fetchNextPage,
    hasMore,
  } = useNotifications();

  const groups = notifications.reduce<Record<string, typeof notifications>>((acc, n) => {
    const key = groupLabel(n.createdAt);
    (acc[key] ??= []).push(n);
    return acc;
  }, {});

  return (
    <Sheet open={isOpen} onOpenChange={(open) => !open && closeNotifications()}>
      <SheetContent
        side="right"
        className="flex w-full max-w-md flex-col border-l border-border/60 bg-surface-snow p-0 shadow-floating [&>button]:hidden"
        aria-label="Notifications"
      >
        <SheetHeader className="border-b border-border/60 px-4 py-4 text-left">
          <div className="flex items-center justify-between gap-2">
            <SheetTitle>Notifications{unreadCount ? ` (${unreadCount})` : ''}</SheetTitle>
            {unreadCount > 0 && (
              <Button variant="ghost" size="sm" onClick={() => markAllRead()}>
                Mark all read
              </Button>
            )}
          </div>
        </SheetHeader>

        <div className="flex-1 overflow-y-auto p-4">
          {isLoading && !notifications.length ? (
            <LoadingRows rows={3} />
          ) : !notifications.length ? (
            <EmptyStateIllustrated
              title="No notifications"
              description="Order updates and alerts will appear here."
              icon={Bell}
              primaryAction={{ label: 'View account', href: '/account/notifications', onClick: closeNotifications }}
            />
          ) : (
            <div className="space-y-6">
              {Object.entries(groups).map(([label, items]) => (
                <div key={label}>
                  <p className="mb-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                  <ul className="space-y-2">
                    {items.map((n) => (
                      <li
                        key={n.id}
                        className={`rounded-lg border p-3 ${n.isRead ? 'opacity-75' : 'border-primary/20 bg-muted/30'}`}
                      >
                        <p className="text-sm font-medium">{n.title}</p>
                        <p className="text-sm text-muted-foreground">{n.message}</p>
                        <p className="mt-1 text-xs text-muted-foreground">{formatDateTime(n.createdAt)}</p>
                        <div className="mt-2 flex gap-2">
                          {!n.isRead && (
                            <Button variant="outline" size="sm" onClick={() => markRead(n.id)}>
                              Mark read
                            </Button>
                          )}
                          {n.linkUrl && (
                            <Button variant="link" size="sm" asChild onClick={closeNotifications}>
                              <Link href={n.linkUrl}>Open</Link>
                            </Button>
                          )}
                          <Button variant="ghost" size="sm" onClick={() => deleteOne(n.id)}>
                            Remove
                          </Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
              {hasMore && (
                <Button variant="outline" className="w-full" onClick={() => fetchNextPage()}>
                  Load more
                </Button>
              )}
            </div>
          )}
        </div>

        <div className="border-t border-border/60 p-4">
          <Button variant="outline" className="w-full" asChild onClick={closeNotifications}>
            <Link href="/account/notifications">View all notifications</Link>
          </Button>
        </div>
      </SheetContent>
    </Sheet>
  );
}
