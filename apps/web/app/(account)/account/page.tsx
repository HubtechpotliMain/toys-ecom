import type { Metadata } from 'next';
import { PageIntro } from '@/components/account/ui/primitives';
import { AccountDashboard } from '@/components/account/AccountDashboard';

export const metadata: Metadata = {
  title: 'My Account',
};

export default function AccountPage() {
  return (
    <>
      <PageIntro title="My account" />
      <AccountDashboard />
    </>
  );
}
