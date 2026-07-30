import type { Metadata } from 'next';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  FeatureCard,
  StepList,
  PrimaryLink,
} from '@/components/content/page-kit';
import { LEGAL_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Security',
  description:
    'Khilona Junction security commitments — payment protection, encryption, data safeguards, and responsible disclosure.',
  path: '/security',
});

export default function SecurityPage() {
  return (
    <ContentPageShell
      eyebrow="Legal"
      title="Security"
      description="Every order is a trust journey. We invest in technology and process so families can shop with confidence."
      breadcrumbLabel="Security"
      accent="legal"
      related={LEGAL_RELATED.filter((l) => l.href !== '/security')}
    >
      <SectionHeading title="Our commitments" />
      <div className="grid gap-4 md:grid-cols-2">
        <FeatureCard title="Payment security" description="Card details are handled by PCI-compliant payment partners. We never store full card numbers on our servers." />
        <FeatureCard title="Encryption" description="Data in transit is protected with TLS. Sensitive secrets are stored using industry-standard encryption controls." />
        <FeatureCard title="Data protection" description="Access to customer data is role-based, audited, and limited to teams that need it to serve you." />
        <FeatureCard title="Monitoring" description="We continuously monitor for abuse, account takeover patterns, and anomalous checkout activity." />
      </div>

      <div className="mt-12">
        <SectionHeading title="Responsible disclosure" description="If you find a vulnerability, tell us privately so we can fix it before it affects customers." />
        <StepList
          steps={[
            { title: 'Report', description: 'Email security@khilonaJunction.in with steps to reproduce.' },
            { title: 'Acknowledge', description: 'We confirm receipt and begin triage.' },
            { title: 'Remediate', description: 'We fix, verify, and share an update with the reporter.' },
            { title: 'Credit', description: 'With permission, we thank researchers who help keep families safe.' },
          ]}
        />
      </div>

      <div className="mt-10">
        <PrimaryLink href="/contact">Contact security team</PrimaryLink>
      </div>
    </ContentPageShell>
  );
}
