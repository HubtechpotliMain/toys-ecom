import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ContentPageHero } from './ContentPageHero';
import { ContentRelatedLinks } from './ContentRelatedLinks';
import { ContentReveal } from './ContentReveal';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';
import { buildMetadata } from '@/lib/seo-engine';
import { PremiumSurface, PremiumTrackDivider } from '@/components/content/premium-theme';

export interface ContentPageLink {
  href: string;
  label: string;
  description?: string;
}

export interface ContentPageShellProps {
  title: string;
  description: string;
  eyebrow?: string;
  breadcrumbLabel: string;
  related?: ContentPageLink[];
  children: ReactNode;
  /** @deprecated kept for call-site compatibility */
  accent?: string;
}

export function buildContentMetadata(opts: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const url = opts.path.startsWith('/') ? opts.path : `/${opts.path}`;
  // Routed through the shared engine: it sets `title.absolute`, so the root
  // layout's `%s | Khilona Junction` template cannot double the site name
  // (confirmed live on /blog and /contact), and it supplies the default OG
  // image these pages were missing.
  return buildMetadata(
    { pageType: 'page', title: opts.title, description: opts.description, canonicalPath: url },
    { title: opts.title, description: opts.description },
  );
}

export function ContentPageShell({
  title,
  description,
  eyebrow,
  breadcrumbLabel,
  related,
  children,
}: ContentPageShellProps) {
  return (
    <div>
      <ContentPageHero title={title} description={description} eyebrow={eyebrow} />

      <PremiumSurface variant="body" className="min-h-[40vh]">
        <div className="container mx-auto px-4 pt-6">
          <Breadcrumbs items={[{ label: breadcrumbLabel }]} />
        </div>

        <div className="container mx-auto max-w-5xl px-4 py-8 md:py-12">
          <ContentReveal>{children}</ContentReveal>
        </div>

        {related && related.length > 0 ? (
          <div className="container mx-auto max-w-5xl px-4 pb-10">
            <PremiumTrackDivider />
            <div className="pt-6">
              <ContentRelatedLinks links={related} />
            </div>
          </div>
        ) : null}
      </PremiumSurface>
      {/* No call-to-action band here: the site footer opens with the same
          CMS "Ready for your next adventure?" block on every page, so a
          second copy in this shell showed it twice, back to back, on every
          help, company and policy page. FooterCta is its only renderer
          (enforced by lib/__tests__/site-cta-single-renderer.test.ts). */}
    </div>
  );
}

export function SectionHeading({
  title,
  description,
}: {
  title: string;
  description?: string;
}) {
  return (
    <div className="mb-6 md:mb-8">
      <h2 className="font-display text-2xl font-bold tracking-tight text-[#0B1220] md:text-3xl">
        {title}
      </h2>
      {description ? <p className="mt-2 max-w-2xl text-[#394150]">{description}</p> : null}
    </div>
  );
}

export function FeatureCard({
  title,
  description,
  icon,
}: {
  title: string;
  description: string;
  icon?: ReactNode;
}) {
  return (
    <div className="group rounded-2xl border border-black/5 bg-white/80 p-6 shadow-soft backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
      {icon ? (
        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-[#FFD400]/40 text-[#0B1220]">
          {icon}
        </div>
      ) : null}
      <h3 className="text-lg font-semibold tracking-tight text-[#0B1220]">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-[#394150]">{description}</p>
    </div>
  );
}

export function StepList({
  steps,
}: {
  steps: Array<{ title: string; description: string }>;
}) {
  return (
    <ol className="space-y-4">
      {steps.map((step, i) => (
        <li
          key={step.title}
          className="flex gap-4 rounded-2xl border border-black/5 bg-white/80 p-5 shadow-soft"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B1220] font-display text-sm font-bold text-white">
            {i + 1}
          </span>
          <div>
            <h3 className="font-semibold text-[#0B1220]">{step.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-[#394150]">{step.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-black/5 py-4 last:border-0 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
      <dt className="text-sm font-semibold text-[#0B1220]">{label}</dt>
      <dd className="text-sm text-[#394150] sm:text-right">{value}</dd>
    </div>
  );
}

export function PrimaryLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center justify-center rounded-full bg-[#0B1220] px-6 py-3 text-sm font-semibold text-white transition hover:bg-[#161f2e]"
    >
      {children}
    </Link>
  );
}
