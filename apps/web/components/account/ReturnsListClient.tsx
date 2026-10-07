'use client';

import Link from 'next/link';
import { RotateCcw } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { useReturns } from '@/hooks/use-returns';
import { ReturnCard } from './ReturnCard';
import { AccountEmpty, Panel } from './ui/primitives';
import { OrderListSkeleton } from './ui/skeletons';

export function ReturnsListClient() {
  const { data: returns, isLoading } = useReturns();

  if (isLoading) return <OrderListSkeleton rows={2} />;

  if (!returns?.length) {
    return (
      <Panel>
        <AccountEmpty
          icon={RotateCcw}
          title="No returns yet"
          description="Returns are started from an order you have received."
          action={
            <Button variant="outline" asChild>
              <Link href="/account/orders">View orders</Link>
            </Button>
          }
        />
      </Panel>
    );
  }

  return (
    <Panel>
      <ul className="divide-y divide-border/70">
        {returns.map((r) => (
          <ReturnCard key={r.id} item={r} />
        ))}
      </ul>
    </Panel>
  );
}
