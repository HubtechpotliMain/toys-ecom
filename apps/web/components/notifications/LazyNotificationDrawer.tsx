'use client';

import dynamic from 'next/dynamic';

const NotificationDrawer = dynamic(
  () => import('@/components/notifications/NotificationDrawer').then((m) => m.NotificationDrawer),
  { ssr: false },
);

export function LazyNotificationDrawer() {
  return <NotificationDrawer />;
}
