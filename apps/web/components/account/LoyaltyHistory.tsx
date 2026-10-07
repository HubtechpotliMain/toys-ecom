'use client';

import { Gift } from 'lucide-react';
import { useLoyaltyTransactions } from '@/hooks/use-loyalty';
import { formatDateTime } from '@/lib/utils';
import { formatStatusLabel } from '@/lib/format';
import { AccountEmpty, Panel } from './ui/primitives';
import { RowListSkeleton } from './ui/skeletons';

export function LoyaltyHistory() {
  const { data: transactions, isLoading } = useLoyaltyTransactions(1);

  if (isLoading) return <RowListSkeleton rows={3} />;

  if (!transactions?.length) {
    return (
      <Panel>
        <AccountEmpty
          icon={Gift}
          title="No points activity yet"
          description="Points land here after your first delivered order."
        />
      </Panel>
    );
  }

  return (
    <Panel>
      <ul className="divide-y divide-border/70">
        {transactions.map((tx) => (
          <li key={tx.id} className="flex min-w-0 items-center gap-3 px-4 py-3">
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-foreground">
                {tx.description ?? formatStatusLabel(tx.type)}
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">{formatDateTime(tx.createdAt)}</p>
            </div>
            <span
              className={
                tx.points >= 0
                  ? 'shrink-0 text-sm font-semibold tabular-nums text-forest-700'
                  : 'shrink-0 text-sm font-semibold tabular-nums text-ember-700'
              }
            >
              {tx.points >= 0 ? '+' : '−'}
              {Math.abs(tx.points)}
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
