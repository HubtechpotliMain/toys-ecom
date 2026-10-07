import Link from 'next/link';
import Image from 'next/image';
import { ChevronRight, Package } from 'lucide-react';
import { formatPrice } from '@/lib/format';
import { formatDate } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';
import { StatusText } from './ui/status';

export interface OrderRowItem {
  productName: string;
  imageUrl: string | null;
  quantity: number;
}

export interface OrderRowData {
  id: string;
  orderNumber: string;
  status: string;
  totalAmount: string;
  createdAt: string;
  items: OrderRowItem[];
  /** Total line count, when the preview is a truncated subset. */
  itemCount?: number;
}

/**
 * One order, as a list row rather than a card.
 *
 * The scan order is fixed across the whole account area and reads top-down on
 * a phone in well under a second: order number → date → what it was →
 * status and amount on one baseline. The amount is the only tabular figure
 * and sits hard right on every row, so a column of orders aligns into a
 * price column the eye can run down.
 *
 * The whole row is a single link. The old card nested a second, independent
 * product link inside the order link, which is invalid in HTML and made the
 * tap target ambiguous on touch; reordering a specific item lives on the
 * order detail page, one tap away.
 */
export function OrderRow({ order }: { order: OrderRowData }) {
  const first = order.items[0];
  const total = order.itemCount ?? order.items.length;
  const extra = Math.max(0, total - 1);
  const summary = first
    ? extra > 0
      ? `${first.productName} + ${extra} more`
      : first.productName
    : total > 0
      ? `${total} item${total === 1 ? '' : 's'}`
      : null;

  return (
    <li className="min-w-0">
      <Link
        href={`/account/orders/${order.id}`}
        className="flex items-start gap-3 p-4 transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-spark-500 active:bg-muted"
      >
        <span className="relative grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-lg border border-border/70 bg-muted/40">
          {first?.imageUrl ? (
            <Image
              src={first.imageUrl}
              alt=""
              fill
              className="object-cover"
              sizes="56px"
              unoptimized={!isOptimizableImageHost(first.imageUrl)}
            />
          ) : (
            <Package className="h-5 w-5 text-muted-foreground" aria-hidden />
          )}
        </span>

        <span className="min-w-0 flex-1">
          {/* The order number gets the full width of the column. It shared a
              baseline with the amount at first and truncated at 360px — the
              one string on the row that is an identifier, so the one string
              that must never be cut. The amount moved down to sit beside the
              status instead, which also gives both a single aligned
              baseline to scan across a list. */}
          <span className="block truncate text-sm font-semibold tracking-tight text-foreground">
            #{order.orderNumber}
          </span>
          <span className="mt-0.5 block text-xs text-muted-foreground">
            {formatDate(order.createdAt)}
          </span>
          {summary && (
            <span className="mt-1.5 block truncate text-sm text-muted-foreground">{summary}</span>
          )}
          <span className="mt-1.5 flex items-baseline justify-between gap-3">
            <StatusText status={order.status} />
            <span className="shrink-0 text-sm font-semibold tabular-nums text-foreground">
              {formatPrice(order.totalAmount)}
            </span>
          </span>
        </span>

        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 self-center text-muted-foreground/70" aria-hidden />
      </Link>
    </li>
  );
}
