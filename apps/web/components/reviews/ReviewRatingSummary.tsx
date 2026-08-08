import type { ProductViewReviewSummary } from '@repo/types';

export function ReviewRatingSummary({ summary }: { summary: ProductViewReviewSummary }) {
  const avg = Number(summary?.averageRating ?? 0);
  const total = summary?.reviewCount ?? 0;

  if (total === 0) return null;

  return (
    <div className="flex flex-wrap items-end gap-4">
      <div>
        <p className="font-display text-3xl font-bold text-surface-ink">{avg.toFixed(1)}</p>
        <p className="text-sm text-surface-ink-muted">{total} reviews</p>
      </div>
      <div className="min-w-[12rem] flex-1 space-y-1">
        {([5, 4, 3, 2, 1] as const).map((star) => {
          const count = summary?.breakdown?.[star] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div key={star} className="flex items-center gap-2 text-xs">
              <span className="w-6 text-surface-ink-muted">{star}★</span>
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface-mist">
                <div className="h-full bg-spark-500" style={{ width: `${pct}%` }} />
              </div>
              <span className="w-8 text-right text-surface-ink-muted">{pct}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
