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
  title: 'Affiliate Program',
  description:
    'Join the Khilona Junction affiliate program — earn commission by sharing toys, gift guides, and play inspiration.',
  path: '/affiliate',
});

export default function AffiliatePage() {
  return (
    <ContentPageShell
      eyebrow="Company"
      title="Affiliate program"
      description="Creators, parents, and educators — earn when your audience discovers toys through your links."
      breadcrumbLabel="Affiliate Program"
      accent="company"
      related={COMPANY_RELATED.filter((l) => l.href !== '/affiliate')}
    >
      <SectionHeading title="Benefits" />
      <div className="grid gap-4 md:grid-cols-3">
        <FeatureCard title="Competitive commission" description="Earn on qualified purchases attributed to your unique links." />
        <FeatureCard title="Creative assets" description="Access brand imagery, gift guides, and seasonal creatives." />
        <FeatureCard title="Real-time tracking" description="Dashboard previews for clicks, conversions, and payouts." />
      </div>

      <div className="mt-12 rounded-3xl border border-border/70 bg-white p-6 shadow-soft md:p-8">
        <SectionHeading
          title="Dashboard preview"
          description="See clicks, orders, and pending payouts in one clean view once your account is approved."
        />
        <div className="grid gap-3 sm:grid-cols-3">
          {['Clicks', 'Orders', 'Earnings'].map((label) => (
            <div key={label} className="rounded-2xl bg-[#FFF8DC] p-5 text-center">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#394150]">{label}</p>
              <p className="mt-2 font-display text-2xl font-bold text-[#0B1220]">—</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-12">
        <SectionHeading title="Registration" />
        <StepList
          steps={[
            { title: 'Apply', description: 'Tell us about your audience and channels.' },
            { title: 'Get approved', description: 'We review fit and brand alignment.' },
            { title: 'Share links', description: 'Promote collections with tracked URLs.' },
            { title: 'Get paid', description: 'Monthly payouts for confirmed orders.' },
          ]}
        />
      </div>

      <div className="mt-10">
        <PrimaryLink href="/contact">Register interest</PrimaryLink>
      </div>
    </ContentPageShell>
  );
}
