'use client';

import { PackageOpen } from 'lucide-react';
import Link from 'next/link';
import { Button } from '@repo/ui/button';
import { EmptyState as EmptyStateBase } from '@repo/ui/empty-state';

interface EmptyStateProps {
  title: string;
  description?: string;
  actionLabel?: string;
  actionHref?: string;
}

export function EmptyState({
  title,
  description,
  actionLabel = 'Browse products',
  actionHref = '/products',
}: EmptyStateProps) {
  return (
    <EmptyStateBase
      title={title}
      description={description}
      icon={PackageOpen}
      action={
        actionHref ? (
          <Button asChild>
            <Link href={actionHref}>{actionLabel}</Link>
          </Button>
        ) : undefined
      }
    />
  );
}
