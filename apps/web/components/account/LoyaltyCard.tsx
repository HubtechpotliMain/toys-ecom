'use client';

import { Skeleton } from '@repo/ui/skeleton';
import { useLoyaltyBalance } from '@/hooks/use-loyalty';
import { Highlight } from './ui/primitives';

/**
 * The balance is the one thing this screen exists to show, so it gets the
 * page's single tinted block and the largest number on it. Tier and lifetime
 * total sit under it as supporting metadata rather than as two more tiles.
 *
 * Only what the balance endpoint actually returns is rendered — points, tier
 * and lifetime earned. There is no customer-facing offers or coupons feed in
 * the current API, so none is drawn here.
 */
export function LoyaltyCard() {
  const { data: balance, isLoading } = useLoyaltyBalance();

  if (isLoading) {
    return (
      <Highlight>
        <Skeleton className="h-9 w-32" />
        <Skeleton className="mt-2 h-4 w-48" />
      </Highlight>
    );
  }

  return (
    <Highlight>
      <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
        Points balance
      </p>
      <p className="mt-1 text-3xl font-semibold tabular-nums tracking-tight text-foreground">
        {balance?.balance ?? 0}
        <span className="ml-1.5 text-base font-medium text-muted-foreground">pts</span>
      </p>
      <p className="mt-1.5 text-sm text-muted-foreground">
        <span className="capitalize">{balance?.tier ?? 'member'}</span> tier ·{' '}
        <span className="tabular-nums">{balance?.lifetimeEarned ?? 0}</span> earned all time
      </p>
    </Highlight>
  );
}
