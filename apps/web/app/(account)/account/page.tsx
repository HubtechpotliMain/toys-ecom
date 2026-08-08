import type { Metadata } from 'next';
import { PageHeader } from '@/components/common/PageHeader';
import { AccountDashboard } from '@/components/account/AccountDashboard';

export const metadata: Metadata = {
  title: 'My Account',
};

export default function AccountPage() {
  return (
    <>
      <PageHeader title="My Account" description="Your dashboard and quick actions" />
      <AccountDashboard />
    </>
  );
}
