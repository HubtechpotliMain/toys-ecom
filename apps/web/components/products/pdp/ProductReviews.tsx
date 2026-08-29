'use client';

import { useState } from 'react';
import Image from 'next/image';
import { ReviewCard } from '@repo/ui/patterns/review-card';
import { Button } from '@repo/ui/button';
import { Input } from '@repo/ui/input';
import type { PDPView, ReviewSort } from '@repo/types';
import { useAuth } from '@/hooks/use-auth';
import { useProductReviews, useReviewVote } from '@/hooks/use-reviews';
import { ReviewRatingSummary } from '@/components/reviews/ReviewRatingSummary';
import { WriteReviewForm } from '@/components/reviews/WriteReviewForm';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface ProductReviewsProps {
  product: PDPView;
}

const SORT_OPTIONS: { value: ReviewSort; label: string }[] = [
  { value: 'newest', label: 'Newest' },
  { value: 'helpful', label: 'Most helpful' },
  { value: 'rating_desc', label: 'Highest rated' },
  { value: 'rating_asc', label: 'Lowest rated' },
];

export function ProductReviews({ product }: ProductReviewsProps) {
  const { isAuthenticated } = useAuth();
  const [sort, setSort] = useState<ReviewSort>('newest');
  const [ratingFilter, setRatingFilter] = useState<number | undefined>();
  const [search, setSearch] = useState('');
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [withPhotos, setWithPhotos] = useState(false);

  const params = {
    sort,
    limit: 10,
    rating: ratingFilter,
    search: search || undefined,
    verified: verifiedOnly || undefined,
    withPhotos: withPhotos || undefined,
  };

  const { data, refetch } = useProductReviews(product.id, params);
  const vote = useReviewVote();
  const reviews = data?.data ?? product.reviews?.items ?? [];
  const hasMore = Boolean(data?.meta?.hasMore);
  const hasReviews = (product.reviews?.summary?.reviewCount ?? 0) > 0;

  return (
    <section id="reviews" className="space-y-6">
      <h2 className="font-display text-xl font-bold text-surface-ink">Customer reviews</h2>

      <ReviewRatingSummary summary={product.reviews?.summary ?? { averageRating: 0, reviewCount: 0, breakdown: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 } }} />

      {hasReviews && (
        <>
          <div className="flex flex-wrap gap-2">
            {SORT_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={sort === opt.value ? 'default' : 'outline'}
                onClick={() => setSort(opt.value)}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Input
              placeholder="Search reviews"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="max-w-xs"
            />
            {[5, 4, 3, 2, 1].map((r) => (
              <Button
                key={r}
                size="sm"
                variant={ratingFilter === r ? 'default' : 'outline'}
                onClick={() => setRatingFilter(ratingFilter === r ? undefined : r)}
              >
                {r}★
              </Button>
            ))}
            <Button size="sm" variant={verifiedOnly ? 'default' : 'outline'} onClick={() => setVerifiedOnly((v) => !v)}>
              Verified only
            </Button>
            <Button size="sm" variant={withPhotos ? 'default' : 'outline'} onClick={() => setWithPhotos((v) => !v)}>
              With photos
            </Button>
          </div>
        </>
      )}

      {!hasReviews && (
        <div className="border border-dashed border-surface-ink/15 px-6 py-10 text-center">
          <p className="font-display text-base font-semibold text-surface-ink">No reviews yet</p>
          <p className="mx-auto mt-1 max-w-sm text-sm text-surface-ink-muted">
            Be the first parent to share how this toy played out at home.
          </p>
        </div>
      )}

      <div className="space-y-4">
        {reviews.map((r) => (
          <div key={r.id} className="space-y-2">
            {r.title && <p className="text-sm font-medium">{r.title}</p>}
            <ReviewCard
              author={r.isAnonymous ? 'Verified buyer' : (r.authorName ?? 'Parent')}
              rating={r.rating}
              body={r.comment}
              date={new Date(r.createdAt).toLocaleDateString('en-IN')}
            />
            {r.isVerifiedPurchase && (
              <p className="text-xs text-muted-foreground">Verified purchase</p>
            )}
            {r.images?.length > 0 && (
              <div className="flex gap-2 pl-1">
                {r.images.map((url, i) => (
                  <div key={url} className="relative h-16 w-16 overflow-hidden rounded-md border">
                    <Image
                      src={url}
                      alt={`Photo ${i + 1} from ${r.isAnonymous ? 'a verified buyer' : (r.authorName ?? 'a parent')}'s review`}
                      fill
                      className="object-cover"
                      sizes="64px"
                      unoptimized={!isOptimizableImageHost(url)}
                    />
                  </div>
                ))}
              </div>
            )}
            {isAuthenticated && (
              <div className="flex gap-2 pl-1">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => vote.mutate({ id: r.id, helpful: true })}
                >
                  Helpful{r.helpfulCount ? ` (${r.helpfulCount})` : ''}
                </Button>
              </div>
            )}
          </div>
        ))}
      </div>

      {hasMore && (
        <Button variant="outline" onClick={() => refetch()}>
          Load more reviews
        </Button>
      )}

      <WriteReviewForm productId={product.id} onSuccess={() => refetch()} />
    </section>
  );
}
