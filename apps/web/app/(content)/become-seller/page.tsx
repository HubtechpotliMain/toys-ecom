import type { Metadata } from 'next';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  FeatureCard,
  StepList,
  PrimaryLink,
} from '@/components/content/page-kit';
import { COMPANY_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Become a Seller',
  description:
    'Sell on Khilona Junction — reach toy-loving families across India with fair commissions, logistics support, and brand storytelling.',
  path: '/become-seller',
});

export default function BecomeSellerPage() {
  return (
    <ContentPageShell
      eyebrow="Company"
      title="Become a seller"
      description="Partner with India’s premium toy destination. We help brands grow through discovery, trust, and delightful delivery."
      breadcrumbLabel="Become a Seller"
      accent="company"
      related={COMPANY_RELATED.filter((l) => l.href !== '/become-seller')}
    >
      <SectionHeading title="Why sell with us" />
      <div className="grid gap-4 md:grid-cols-3">
        <FeatureCard title="Curated audience" description="Parents who value safety, quality, and educational play — not race-to-bottom pricing alone." />
        <FeatureCard title="Brand storytelling" description="Collection pages, editorial features, and seasonal campaigns that elevate your catalog." />
        <FeatureCard title="Ops support" description="Warehousing partners, packaging guidelines, and clear SLAs for dispatch." />
      </div>

      <div className="mt-12 grid gap-4 md:grid-cols-2">
        <FeatureCard
          title="Commission"
          description="Transparent category-based commissions starting competitively for premium toys. Volume tiers unlock better rates."
        />
        <FeatureCard
          title="Seller requirements"
          description="Valid GST, product authenticity proofs, safety certifications where applicable, and reliable fulfillment capacity."
        />
      </div>

      <div className="mt-12">
        <SectionHeading title="How it works" />
        <StepList
          steps={[
            { title: 'Apply', description: 'Share brand details, catalog sample, and fulfillment model.' },
            { title: 'Review', description: 'Our merchandising team evaluates fit, quality, and demand.' },
            { title: 'Onboard', description: 'Complete KYC, integrate inventory, and set shipping rules.' },
            { title: 'Go live', description: 'Launch with campaign support and performance dashboards.' },
          ]}
        />
      </div>

      <div className="mt-10">
        <PrimaryLink href="/contact">Apply now</PrimaryLink>
      </div>
    </ContentPageShell>
  );
}
