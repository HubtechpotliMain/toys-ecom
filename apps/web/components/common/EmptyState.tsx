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
  /** Marks the action as a way out of a dead-end search, for `RecoveryClickTracker`. */
  actionRecovery?: string;
}

export function EmptyState({
  title,
  description,
  actionLabel = 'Browse products',
  actionHref = '/products',
  actionRecovery,
}: EmptyStateProps) {
  return (
    <EmptyStateBase
      title={title}
      description={description}
      icon={PackageOpen}
      action={
        actionHref ? (
          <Button asChild>
            <Link href={actionHref} data-recovery={actionRecovery}>{actionLabel}</Link>
          </Button>
        ) : undefined
      }
    />
  );
}
