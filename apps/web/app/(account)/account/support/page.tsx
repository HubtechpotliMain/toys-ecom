import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { PageHeader } from '@/components/common/PageHeader';
import { SupportTickets } from '@/components/account/SupportTickets';

export const metadata: Metadata = { title: 'Support' };

export default async function SupportPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');
  return (
    <>
      <PageHeader title="Support" description="Get help with orders and account issues" />
      <SupportTickets />
    </>
  );
}
