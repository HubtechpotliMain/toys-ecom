import type { Metadata } from 'next';
import { PageHeader } from '@/components/common/PageHeader';
import { NotificationCenter } from '@/components/account/NotificationCenter';

export const metadata: Metadata = { title: 'Notifications' };

export default function NotificationsPage() {
  return (
    <>
      <PageHeader title="Notifications" description="Stay updated on orders and account activity" />
      <NotificationCenter />
    </>
  );
}
