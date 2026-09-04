'use client';

import Link from 'next/link';
import { ArrowRight, Compass } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { PageHeader } from '@/components/page-header';

type RelatedLink = { href: string; label: string };

type EnterpriseModulePageProps = {
  title: string;
  description: string;
  /** When API is wired, pass live content as children instead of empty state. */
  children?: React.ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  primaryAction?: RelatedLink;
  related?: RelatedLink[];
};

/**
 * Standard empty/ready shell for restored sidebar modules.
 * Prefer real data via children; never leave a broken route.
 * Do not accept React component props (e.g. Lucide icons) — those break
 * Server Component → Client Component serialization during prerender.
 */
export function EnterpriseModulePage({
  title,
  description,
  children,
  emptyTitle = 'Nothing here yet',
  emptyDescription = 'This module is registered and reachable. Connect its data source, or jump to a related tool below to keep working.',
  primaryAction,
  related = [],
}: EnterpriseModulePageProps) {
  return (
    <>
      <PageHeader title={title} description={description} />
      {children ?? (
        <div className="rounded-[12px] border border-dashed border-black/[0.12] bg-card/60 px-8 py-14 text-center shadow-soft">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Compass className="h-5 w-5" />
          </span>
          <h2 className="text-base font-semibold text-foreground">{emptyTitle}</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{emptyDescription}</p>

          {(primaryAction || related.length > 0) && (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
              {primaryAction ? (
                <Button size="sm" asChild>
                  <Link href={primaryAction.href}>
                    {primaryAction.label}
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </Button>
              ) : null}
              {related.map((r) => (
                <Button key={r.href} variant="outline" size="sm" asChild>
                  <Link href={r.href}>{r.label}</Link>
                </Button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}
