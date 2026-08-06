import type { Metadata } from 'next';
import { COMPANY } from '@/lib/company';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  FeatureCard,
  InfoRow,
  PrimaryLink,
} from '@/components/content/page-kit';
import { COMPANY_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Investor Relations',
  description:
    'Investor relations for Khilona Junction — mission, growth focus, and contact for partnership or funding conversations.',
  path: '/investor',
});

export default function InvestorPage() {
  return (
    <ContentPageShell
      eyebrow="Company"
      title="Investor relations"
      description="We are building the trusted platform for childhood play in India — thoughtfully, sustainably, and at scale."
      breadcrumbLabel="Investor Relations"
      accent="company"
      related={COMPANY_RELATED.filter((l) => l.href !== '/investor')}
    >
      <SectionHeading title="Investment thesis" />
      <div className="grid gap-4 md:grid-cols-3">
        <FeatureCard title="Category leadership" description="Premium toys remain under-digitized; families want trust, curation, and convenience." />
        <FeatureCard title="Brand + marketplace" description="Owned experience plus partner brands creates durable assortment advantage." />
        <FeatureCard title="Retention loops" description="Age progression, gifting, and discovery tools drive repeat journeys." />
      </div>

      <div className="mt-12 rounded-3xl border border-border/70 bg-white p-6 shadow-soft md:p-8">
        <SectionHeading title="Contact IR" />
        <dl>
          <InfoRow label="Email" value="investors@khilonaJunction.in" />
          <InfoRow label="Registered office" value={COMPANY.addressLine} />
          <InfoRow label="Legal entity" value={COMPANY.legalEntity} />
          <InfoRow label="GSTIN" value={COMPANY.gstin} />
          <InfoRow label="Phone" value={COMPANY.phoneDisplay} />
          <InfoRow label="Updates" value="Shareholder updates shared privately with approved parties" />
        </dl>
        <div className="mt-6">
          <PrimaryLink href="/contact">Reach IR team</PrimaryLink>
        </div>
      </div>
    </ContentPageShell>
  );
}
