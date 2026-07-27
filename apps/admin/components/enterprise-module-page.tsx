'use client';

import Link from 'next/link';
import type { LucideIcon } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';

type RelatedLink = { href: string; label: string };

type EnterpriseModulePageProps = {
  title: string;
  description: string;
  icon?: LucideIcon;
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
 */
export function EnterpriseModulePage({
  title,
  description,
  icon: Icon,
  children,
  emptyTitle = 'Ready for operations',
  emptyDescription = 'This module is registered in the admin shell. Connect data below or use related tools to continue.',
  primaryAction,
  related = [],
}: EnterpriseModulePageProps) {
  return (
    <>
      <PageHeader title={title} description={description} />
      {children ?? (
        <Card>
          <CardHeader className="flex flex-row items-center gap-3">
            {Icon ? <Icon className="h-5 w-5 text-muted-foreground" /> : null}
            <CardTitle className="text-lg">{emptyTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-muted-foreground">{emptyDescription}</p>
            <div className="flex flex-wrap gap-2">
              {primaryAction ? (
                <Button asChild>
                  <Link href={primaryAction.href}>{primaryAction.label}</Link>
                </Button>
              ) : null}
              {related.map((r) => (
                <Button key={r.href} variant="outline" asChild>
                  <Link href={r.href}>{r.label}</Link>
                </Button>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </>
  );
}
