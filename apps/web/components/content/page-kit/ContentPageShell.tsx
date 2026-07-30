import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import { ContentPageHero } from './ContentPageHero';
import { ContentPageCta } from './ContentPageCta';
import { ContentRelatedLinks } from './ContentRelatedLinks';
import { ContentReveal } from './ContentReveal';
import { Breadcrumbs } from '@/components/common/Breadcrumbs';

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
  /** Optional hero accent illustration key */
  accent?: 'help' | 'company' | 'legal' | 'gift' | 'track' | 'store';
}

export function buildContentMetadata(opts: {
  title: string;
  description: string;
  path: string;
}): Metadata {
  const url = opts.path.startsWith('/') ? opts.path : `/${opts.path}`;
  const fullTitle = `${opts.title} | Khilona Junction`;
  return {
    title: fullTitle,
    description: opts.description,
    alternates: { canonical: url },
    openGraph: {
      title: fullTitle,
      description: opts.description,
      url,
      type: 'website',
      siteName: 'Khilona Junction',
    },
    twitter: {
      card: 'summary_large_image',
      title: fullTitle,
      description: opts.description,
    },
  };
}

export function ContentPageShell({
  title,
  description,
  eyebrow,
  breadcrumbLabel,
  related,
  children,
  accent = 'help',
}: ContentPageShellProps) {
  return (
    <div className="pb-4">
      <ContentPageHero
        title={title}
        description={description}
        eyebrow={eyebrow}
        accent={accent}
      />

      <div className="container mx-auto px-4 pt-6">
        <Breadcrumbs items={[{ label: breadcrumbLabel }]} />
      </div>

      <div className="container mx-auto max-w-5xl px-4 py-8 md:py-12">
        <ContentReveal>{children}</ContentReveal>
      </div>

      {related && related.length > 0 ? (
        <div className="container mx-auto max-w-5xl px-4 pb-8">
          <ContentRelatedLinks links={related} />
        </div>
      ) : null}

      <ContentPageCta />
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
      <h2 className="font-display text-2xl font-bold tracking-tight text-foreground md:text-3xl">
        {title}
      </h2>
      {description ? (
        <p className="mt-2 max-w-2xl text-muted-foreground">{description}</p>
      ) : null}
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
    <div className="group rounded-2xl border border-border/70 bg-white p-6 shadow-soft transition-all duration-300 hover:-translate-y-1 hover:shadow-md">
      {icon ? (
        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-spark-400/30 text-foreground">
          {icon}
        </div>
      ) : null}
      <h3 className="text-lg font-semibold tracking-tight text-foreground">{title}</h3>
      <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{description}</p>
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
          className="flex gap-4 rounded-2xl border border-border/60 bg-white/80 p-5 shadow-soft"
        >
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#0B1220] font-display text-sm font-bold text-white">
            {i + 1}
          </span>
          <div>
            <h3 className="font-semibold text-foreground">{step.title}</h3>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{step.description}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex flex-col gap-1 border-b border-border/50 py-4 last:border-0 sm:flex-row sm:items-start sm:justify-between sm:gap-8">
      <dt className="text-sm font-semibold text-foreground">{label}</dt>
      <dd className="text-sm text-muted-foreground sm:text-right">{value}</dd>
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
