import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { ReturnSummary } from '@repo/types';
import { formatPrice, formatStatusLabel } from '@/lib/format';
import { formatDate } from '@/lib/utils';
import { StatusText } from './ui/status';

/**
 * A return as a list row, matching OrderRow's scan order exactly — what it
 * refers to, when, then state and money on one baseline. A customer moving
 * between Orders and Returns should not have to re-learn where to look.
 */
export function ReturnCard({ item }: { item: ReturnSummary }) {
  const refund = item.refundAmount ? parseFloat(item.refundAmount) : 0;

  return (
    <li className="min-w-0">
      <Link
        href={`/account/returns/${item.id}`}
        className="flex items-center gap-3 p-4 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spark-500 active:bg-muted"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-sm font-semibold tracking-tight text-foreground">
              Return · #{item.orderNumber}
            </span>
            {refund > 0 && (
              <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
                {formatPrice(item.refundAmount!)}
              </span>
            )}
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {formatDate(item.createdAt)}
            {item.reason ? ` · ${formatStatusLabel(item.reason)}` : ''}
          </span>
          <span className="mt-1.5 block">
            <StatusText status={item.status} />
          </span>
        </span>
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70" aria-hidden />
      </Link>
    </li>
  );
}
