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
  title: 'Careers',
  description:
    'Careers at Khilona Junction — join a toy-loving team building India’s most joyful ecommerce experience.',
  path: '/careers',
});

export default function CareersPage() {
  return (
    <ContentPageShell
      eyebrow="Company"
      title="Careers at Khilona Junction"
      description="We are builders, storytellers, and play experts. Come help families discover toys that matter."
      breadcrumbLabel="Careers"
      accent="company"
      related={COMPANY_RELATED.filter((l) => l.href !== '/careers')}
    >
      <SectionHeading title="Life at the Junction" description="Hybrid-friendly teams, thoughtful benefits, and a culture that celebrates curiosity." />
      <div className="grid gap-4 md:grid-cols-3">
        <FeatureCard title="Play-first culture" description="We test products, celebrate festivals, and keep childhood wonder in every decision." />
        <FeatureCard title="Growth tracks" description="Clear leveling, mentorship, and learning budgets for every role." />
        <FeatureCard title="Impact you can see" description="Your work reaches families across India — fast feedback, real outcomes." />
      </div>

      <div className="mt-12">
        <SectionHeading title="Open positions" description="We hire across product, engineering, catalog, logistics, and customer care." />
        <div className="space-y-3">
          {[
            { role: 'Frontend Engineer', loc: 'Bengaluru / Remote-friendly' },
            { role: 'Catalog Operations Specialist', loc: 'Bengaluru' },
            { role: 'Customer Experience Lead', loc: 'Hybrid — Bengaluru' },
            { role: 'Brand Marketing Manager', loc: 'Bengaluru' },
          ].map((job) => (
            <div
              key={job.role}
              className="flex flex-col justify-between gap-3 rounded-2xl border border-border/70 bg-white p-5 shadow-soft sm:flex-row sm:items-center"
            >
              <div>
                <p className="font-semibold text-foreground">{job.role}</p>
                <p className="text-sm text-muted-foreground">{job.loc}</p>
              </div>
              <PrimaryLink href="/contact">Apply</PrimaryLink>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-12 grid gap-4 md:grid-cols-2">
        <FeatureCard title="Benefits" description="Health cover, wellness allowance, parental leave, and festival gifting for your family." />
        <FeatureCard title="Culture" description="Respectful debates, async writing, and zero tolerance for politics that slow play." />
      </div>

      <div className="mt-12">
        <SectionHeading title="Hiring process" />
        <StepList
          steps={[
            { title: 'Apply', description: 'Share your resume and a short note on why toys excite you.' },
            { title: 'Intro chat', description: 'A warm conversation with recruiting about role fit.' },
            { title: 'Skills deep-dive', description: 'Practical exercise or portfolio review with the team.' },
            { title: 'Offer', description: 'Transparent compensation and a clear start plan.' },
          ]}
        />
      </div>
    </ContentPageShell>
  );
}
