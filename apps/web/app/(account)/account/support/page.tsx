import type { Metadata } from 'next';
import { PageIntro } from '@/components/account/ui/primitives';
import { SupportTickets } from '@/components/account/SupportTickets';

export const metadata: Metadata = { title: 'Help & support' };

export default function SupportPage() {
  return (
    <>
      <PageIntro
        title="Help & support"
        description="Get help with an order, a payment or your account"
        backHref="/account"
      />
      <SupportTickets />
    </>
  );
}
