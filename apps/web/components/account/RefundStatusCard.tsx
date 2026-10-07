import { formatDateTime } from '@/lib/utils';
import { formatPrice } from '@/lib/format';
import { DataRow, Panel } from './ui/primitives';
import { StatusText } from './ui/status';

interface RefundStatusCardProps {
  refund: {
    id: string;
    amount: string;
    status: string;
    processedAt: string | null;
  };
}

export function RefundStatusCard({ refund }: RefundStatusCardProps) {
  return (
    <Panel className="px-4 py-2">
      <dl className="divide-y divide-border/70">
        <DataRow label="Amount">
          {/* formatPrice, not a hand-written ₹ — the rest of the account
              renders money through the same en-IN formatter, so an amount
              here grouped as 1,021 instead of 1021 matched nothing. */}
          <span className="tabular-nums">{formatPrice(refund.amount)}</span>
        </DataRow>
        <DataRow label="Status">
          <StatusText status={refund.status} />
        </DataRow>
        {refund.processedAt && <DataRow label="Processed">{formatDateTime(refund.processedAt)}</DataRow>}
      </dl>
    </Panel>
  );
}
