import type { Metadata } from 'next';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  FeatureCard,
} from '@/components/content/page-kit';
import { LEGAL_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Compliance',
  description:
    'Khilona Junction compliance — consumer rights, data protection practices, product safety expectations, and policy governance.',
  path: '/compliance',
});

export default function CompliancePage() {
  return (
    <ContentPageShell
      eyebrow="Legal"
      title="Compliance"
      description="We operate with respect for consumer rights, product safety expectations, and responsible data practices."
      breadcrumbLabel="Compliance"
      accent="legal"
      related={LEGAL_RELATED.filter((l) => l.href !== '/compliance')}
    >
      <SectionHeading title="What we align to" />
      <div className="grid gap-4 md:grid-cols-2">
        <FeatureCard
          title="Consumer rights"
          description="Clear pricing, honest descriptions, and accessible grievance pathways for orders and returns."
        />
        <FeatureCard
          title="Product expectations"
          description="We prioritize brands and sellers who meet age grading, labeling, and safety documentation standards."
        />
        <FeatureCard
          title="Data compliance"
          description="Personal data is collected for clear purposes — fulfilling orders, support, and improving experience — with lawful bases documented internally."
        />
        <FeatureCard
          title="Policy governance"
          description="Legal pages are reviewed as products, partners, and regulations evolve. Material changes are dated and communicated where required."
        />
      </div>

      <div className="mt-12 space-y-4 text-sm leading-relaxed text-muted-foreground">
        <p>
          For compliance inquiries, partner certifications, or formal notices, contact{' '}
          <strong className="text-foreground">compliance@khilonaJunction.in</strong>.
        </p>
        <p>
          This page summarizes our approach and does not replace jurisdiction-specific legal advice.
          Detailed terms live in our Privacy Policy, Terms, and related policy documents.
        </p>
      </div>
    </ContentPageShell>
  );
}
