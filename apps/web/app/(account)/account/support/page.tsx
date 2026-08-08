import type { Metadata } from 'next';
import { PageHeader } from '@/components/common/PageHeader';
import { SupportTickets } from '@/components/account/SupportTickets';

export const metadata: Metadata = { title: 'Support' };

export default function SupportPage() {
  return (
    <>
      <PageHeader title="Support" description="Get help with orders and account issues" />
      <SupportTickets />
    </>
  );
}
