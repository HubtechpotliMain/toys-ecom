import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getAccessToken } from '@/lib/auth-server';
import { PageHeader } from '@/components/common/PageHeader';
import { LoyaltyCard } from '@/components/account/LoyaltyCard';
import { LoyaltyHistory } from '@/components/account/LoyaltyHistory';

export const metadata: Metadata = { title: 'Loyalty' };

export default async function LoyaltyPage() {
  const token = await getAccessToken();
  if (!token) redirect('/login');
  return (
    <>
      <PageHeader title="Loyalty rewards" description="Earn points on every order" />
      <div className="space-y-8">
        <LoyaltyCard />
        <div>
          <h2 className="mb-4 font-semibold">Transaction history</h2>
          <LoyaltyHistory />
        </div>
      </div>
    </>
  );
}
