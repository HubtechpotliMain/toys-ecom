'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PackageSearch } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { useReturn, useCancelReturn } from '@/hooks/use-returns';
import { RefundStatusCard } from '@/components/account/RefundStatusCard';
import { formatDateTime } from '@/lib/utils';
import { formatStatusLabel } from '@/lib/format';
import { AccountEmpty, DataRow, Panel, Section } from './ui/primitives';
import { OrderListSkeleton } from './ui/skeletons';
import { StatusPill } from './ui/status';

export function ReturnDetailClient() {
  const params = useParams<{ id: string }>();
  const { data: ret, isLoading } = useReturn(params.id);
  const cancelReturn = useCancelReturn();

  if (isLoading) return <OrderListSkeleton rows={2} />;

  if (!ret) {
    return (
      <Panel>
        <AccountEmpty
          icon={PackageSearch}
          title="Return not found"
          description="We couldn't find that return request on this account."
          action={
            <Button variant="outline" asChild>
              <Link href="/account/returns">Back to returns</Link>
            </Button>
          }
        />
      </Panel>
    );
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <StatusPill status={ret.status} />
        <Link
          href={`/account/orders/${ret.orderId}`}
          className="rounded text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
        >
          Order #{ret.orderNumber}
        </Link>
      </div>

      <Section title="Request">
        <Panel className="px-4 py-2">
          <dl className="divide-y divide-border/70">
            <DataRow label="Submitted">{formatDateTime(ret.createdAt)}</DataRow>
            <DataRow label="Reason">{formatStatusLabel(ret.reason)}</DataRow>
            {ret.notes && (
              <DataRow label="Notes">
                <span className="break-words font-normal text-muted-foreground">{ret.notes}</span>
              </DataRow>
            )}
          </dl>
        </Panel>
      </Section>

      <Section title={`Items (${ret.items.length})`}>
        <Panel>
          <ul className="divide-y divide-border/70">
            {ret.items.map((item) => (
              <li key={item.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <span className="min-w-0 break-words text-sm font-medium text-foreground">
                  {item.productName}
                </span>
                <span className="shrink-0 text-sm tabular-nums text-muted-foreground">
                  Qty {item.quantity}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </Section>

      {ret.refund && (
        <Section title="Refund">
          <RefundStatusCard refund={ret.refund} />
        </Section>
      )}

      {ret.status === 'requested' && (
        <Button
          variant="outline"
          onClick={() => cancelReturn.mutate(params.id)}
          disabled={cancelReturn.isPending}
        >
          Cancel return
        </Button>
      )}
    </div>
  );
}
