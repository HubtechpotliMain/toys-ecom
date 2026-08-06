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
  title: 'Press & Media',
  description:
    'Press and media resources for Khilona Junction — brand story, logos, spokesperson requests, and newsroom contact.',
  path: '/press',
});

export default function PressPage() {
  return (
    <ContentPageShell
      eyebrow="Company"
      title="Press & media"
      description="Journalists and creators — here is how to cover Khilona Junction accurately and beautifully."
      breadcrumbLabel="Press & Media"
      accent="company"
      related={COMPANY_RELATED.filter((l) => l.href !== '/press')}
    >
      <SectionHeading title="Brand snapshot" />
      <div className="grid gap-4 md:grid-cols-3">
        <FeatureCard title="Who we are" description="A premium toy destination focused on safety, joy, and educational play for Indian families." />
        <FeatureCard title="What we offer" description="Curated brands, discovery tools, and cinematic shopping experiences online and in stores." />
        <FeatureCard title="Where we operate" description="Pan-India ecommerce with growing experience stores in major metros." />
      </div>

      <div className="mt-12 rounded-3xl border border-border/70 bg-white p-6 shadow-soft md:p-8">
        <SectionHeading title="Media kit" description="Request logos, product photography guidelines, and founder bios." />
        <dl>
          <InfoRow label="Press email" value="press@khilonaJunction.in" />
          <InfoRow label="Legal entity" value={COMPANY.legalEntity} />
          <InfoRow label="Registered office" value={COMPANY.addressLine} />
          <InfoRow label="Phone" value={COMPANY.phoneDisplay} />
          <InfoRow label="GSTIN" value={COMPANY.gstin} />
          <InfoRow label="Response time" value="Within 2 business days" />
          <InfoRow label="Spokespeople" value="Founders & Head of Brand available for interviews" />
        </dl>
        <div className="mt-6">
          <PrimaryLink href="/contact">Request media kit</PrimaryLink>
        </div>
      </div>
    </ContentPageShell>
  );
}
