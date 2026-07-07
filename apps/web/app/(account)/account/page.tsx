import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { PageHeader } from '@/components/common/PageHeader';
import { AccountDashboard } from '@/components/account/AccountDashboard';

export const metadata: Metadata = {
  title: 'My Account',
};

export default async function AccountPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');

  return (
    <>
      <PageHeader title="My Account" description="Your dashboard and quick actions" />
      <AccountDashboard />
    </>
  );
}
