import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { PageHeader } from '@/components/common/PageHeader';
import { NotificationCenter } from '@/components/account/NotificationCenter';

export const metadata: Metadata = { title: 'Notifications' };

export default async function NotificationsPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');
  return (
    <>
      <PageHeader title="Notifications" description="Stay updated on orders and account activity" />
      <NotificationCenter />
    </>
  );
}
