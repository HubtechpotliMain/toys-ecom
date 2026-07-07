'use client';

import { useLoyaltyTransactions } from '@/hooks/use-loyalty';
import { formatDateTime } from '@/lib/utils';

export function LoyaltyHistory() {
  const { data: transactions, isLoading } = useLoyaltyTransactions(1);

  if (isLoading) return <p className="text-muted-foreground">Loading history...</p>;
  if (!transactions?.length) return <p className="text-muted-foreground">No transactions yet.</p>;

  return (
    <ul className="divide-y rounded-lg border">
      {transactions.map((tx) => (
        <li key={tx.id} className="flex items-center justify-between p-4 text-sm">
          <div>
            <p className="font-medium">{tx.description ?? tx.type}</p>
            <p className="text-xs text-muted-foreground">{formatDateTime(tx.createdAt)}</p>
          </div>
          <span className={tx.points >= 0 ? 'text-success font-medium' : 'text-destructive font-medium'}>
            {tx.points >= 0 ? '+' : ''}{tx.points}
          </span>
        </li>
      ))}
    </ul>
  );
}
