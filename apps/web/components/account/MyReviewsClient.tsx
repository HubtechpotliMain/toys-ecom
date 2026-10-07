'use client';

import Link from 'next/link';
import { Star } from 'lucide-react';
import { RatingStars } from '@repo/ui/rating-stars';
import { Button } from '@repo/ui/button';
import { useMyReviews } from '@/hooks/use-reviews';
import { formatDate } from '@/lib/utils';
import { formatStatusLabel } from '@/lib/format';
import { AccountEmpty, Panel } from './ui/primitives';
import { RowListSkeleton } from './ui/skeletons';
import { StatusText } from './ui/status';

export function MyReviewsClient() {
  const { data: reviews = [], isLoading } = useMyReviews();

  if (isLoading) return <RowListSkeleton rows={3} />;

  if (!reviews.length) {
    return (
      <Panel>
        <AccountEmpty
          icon={Star}
          title="No reviews yet"
          description="Reviews can be written from a product you have received."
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
        {reviews.map((r) => (
          <li key={r.id} className="min-w-0 px-4 py-3.5">
            <div className="flex items-baseline justify-between gap-3">
              <Link
                href={`/products/${r.productId}`}
                className="min-w-0 truncate rounded text-sm font-medium text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500"
              >
                {r.productName}
              </Link>
              <span className="shrink-0 text-xs text-muted-foreground">{formatDate(r.createdAt)}</span>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
              <RatingStars rating={r.rating} size="sm" />
              {/* `pending` here means awaiting moderation, not a problem —
                  the neutral/waiting tone keeps it from reading as an error. */}
              <StatusText status={r.status} label={formatStatusLabel(r.status)} />
            </div>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
