import type { Metadata } from 'next';
import { PageIntro, Section } from '@/components/account/ui/primitives';
import { LoyaltyCard } from '@/components/account/LoyaltyCard';
import { LoyaltyHistory } from '@/components/account/LoyaltyHistory';

export const metadata: Metadata = { title: 'Loyalty & offers' };

export default function LoyaltyPage() {
  return (
    <>
      <PageIntro
        title="Loyalty & offers"
        description="Earn points on every order you receive"
        backHref="/account"
      />
      <div className="space-y-8">
        <LoyaltyCard />
        <Section title="Points activity">
          <LoyaltyHistory />
        </Section>
      </div>
    </>
  );
}
