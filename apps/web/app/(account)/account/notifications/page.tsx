import type { Metadata } from 'next';
import { PageIntro } from '@/components/account/ui/primitives';
import { NotificationCenter } from '@/components/account/NotificationCenter';

export const metadata: Metadata = { title: 'Notifications' };

export default function NotificationsPage() {
  return (
    <>
      <PageIntro
        title="Notifications"
        description="Order updates and account activity"
        backHref="/account"
      />
      <NotificationCenter />
    </>
  );
}
