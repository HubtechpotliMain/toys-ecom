'use client';

import Link from 'next/link';
import { RatingStars } from '@repo/ui/rating-stars';
import { useMyReviews } from '@/hooks/use-reviews';
import { formatDateTime } from '@/lib/utils';
import { LoadingRows } from '@/components/common/LoadingRows';

export function MyReviewsClient() {
  const { data: reviews = [], isLoading } = useMyReviews();

  if (isLoading) return <LoadingRows rows={3} />;

  if (!reviews.length) {
    return <p className="text-muted-foreground">You have not written any reviews yet.</p>;
  }

  return (
    <ul className="space-y-4">
      {reviews.map((r) => (
        <li key={r.id} className="rounded-lg border p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <Link href={`/products/${r.productId}`} className="font-medium hover:underline">
                {r.productName}
              </Link>
              <div className="mt-1 flex items-center gap-2">
                <RatingStars rating={r.rating} size="sm" />
                <span className="text-xs capitalize text-muted-foreground">{r.status}</span>
              </div>
            </div>
            <span className="text-xs text-muted-foreground">{formatDateTime(r.createdAt)}</span>
          </div>
        </li>
      ))}
    </ul>
  );
}
