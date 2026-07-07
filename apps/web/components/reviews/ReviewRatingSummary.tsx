'use client';

import { RatingStars } from '@repo/ui/rating-stars';
import type { ProductPagePayload } from '@repo/types';

interface ReviewRatingSummaryProps {
  summary: ProductPagePayload['reviewSummary'];
}

export function ReviewRatingSummary({ summary }: ReviewRatingSummaryProps) {
  if (summary.reviewCount <= 0) return null;

  const total = Object.values(summary.breakdown).reduce((a, b) => a + b, 0) || 1;

  return (
    <div className="flex flex-col gap-6 rounded-xl border bg-card p-4 sm:flex-row">
      <div className="text-center sm:min-w-[120px]">
        <p className="text-4xl font-bold">{summary.averageRating.toFixed(1)}</p>
        <RatingStars rating={summary.averageRating} />
        <p className="mt-1 text-sm text-muted-foreground">{summary.reviewCount} reviews</p>
      </div>
      <div className="flex-1 space-y-1">
        {([5, 4, 3, 2, 1] as const).map((star) => (
          <div key={star} className="flex items-center gap-2 text-sm">
            <span className="w-8">{star}★</span>
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full bg-primary"
                style={{ width: `${((summary.breakdown[star] ?? 0) / total) * 100}%` }}
              />
            </div>
            <span className="w-8 text-muted-foreground">{summary.breakdown[star]}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
