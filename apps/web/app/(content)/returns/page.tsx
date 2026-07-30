import type { Metadata } from 'next';
import Link from 'next/link';
import {
  buildContentMetadata,
  ContentPageShell,
  SectionHeading,
  StepList,
  FeatureCard,
  PrimaryLink,
} from '@/components/content/page-kit';
import { HELP_RELATED } from '@/components/content/page-kit/related';

export const metadata: Metadata = buildContentMetadata({
  title: 'Returns & Exchanges',
  description:
    'Easy returns and exchanges at Khilona Junction. Request a pickup, we inspect carefully, and refund eligible orders quickly.',
  path: '/returns',
});

const STEPS = [
  {
    title: 'Request a return',
    description: 'Start from My Orders within the return window and choose a reason.',
  },
  {
    title: 'Schedule pickup',
    description: 'We arrange a free pickup from your address on most pin codes.',
  },
  {
    title: 'Inspection',
    description: 'Our team verifies product condition and packaging completeness.',
  },
  {
    title: 'Refund or exchange',
    description: 'Approved returns are refunded to the original payment method or exchanged.',
  },
];

export default function ReturnsPage() {
  return (
    <ContentPageShell
      eyebrow="Help Center"
      title="Returns & exchanges"
      description="Changed your mind or received the wrong toy? We make returns simple, transparent, and child-safe."
      breadcrumbLabel="Returns & Exchanges"
      accent="help"
      related={HELP_RELATED.filter((l) => l.href !== '/returns')}
    >
      <SectionHeading title="How returns work" description="Four clear steps from request to resolution." />
      <StepList steps={STEPS} />

      <div className="mt-12 grid gap-4 md:grid-cols-3">
        <FeatureCard
          title="7-day window"
          description="Most products can be returned within 7 days of delivery if unused and in original packaging."
        />
        <FeatureCard
          title="Free pickups"
          description="Doorstep pickup is free on eligible orders across major cities and towns."
        />
        <FeatureCard
          title="Fast refunds"
          description="Once approved, refunds typically reflect in 5–7 business days depending on your bank."
        />
      </div>

      <div className="mt-12 rounded-3xl border border-border/70 bg-white p-6 shadow-soft md:p-8">
        <SectionHeading
          title="Before you return"
          description="Keep tags, manuals, and the original box intact. Personalized or opened hygiene items may be non-returnable."
        />
        <div className="flex flex-wrap gap-3">
          <PrimaryLink href="/account/returns/new">Start a return</PrimaryLink>
          <Link
            href="/refund"
            className="inline-flex items-center justify-center rounded-full border border-[#0B1220] px-6 py-3 text-sm font-semibold text-[#0B1220]"
          >
            Read refund policy
          </Link>
        </div>
      </div>
    </ContentPageShell>
  );
}
