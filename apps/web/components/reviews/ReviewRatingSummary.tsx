import type { ProductViewReviewSummary } from '@repo/types';

export function ReviewRatingSummary({ summary }: { summary: ProductViewReviewSummary }) {
  const avg = Number(summary?.averageRating ?? 0);
  const total = summary?.reviewCount ?? 0;
  return (
    <div className="flex flex-wrap items-end gap-4">
      <div>
        <p className="text-3xl font-bold">{avg.toFixed(1)}</p>
        <p className="text-sm text-muted-foreground">{total} reviews</p>
      </div>
      <div className="min-w-[12rem] flex-1 space-y-1">
        {([5, 4, 3, 2, 1] as const).map((star) => {
          const count = summary?.breakdown?.[star] ?? 0;
          const pct = total > 0 ? Math.round((count / total) * 100) : 0;
          return (
            <div key={star} className="flex items-center gap-2 text-xs">
              <span className="w-6">{star}★</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-muted">
                <div className="h-full bg-primary" style={{ width: `${pct}%` }} />
              </div>
              <span className="w-8 text-right text-muted-foreground">{pct}%</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
