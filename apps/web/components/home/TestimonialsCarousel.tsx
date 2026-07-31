'use client';

import { ReviewCard } from '@repo/ui/patterns/review-card';
import { Carousel, CarouselItem } from '@repo/ui/carousel';
import type { FeaturedReview } from '@/lib/api-types';

export function TestimonialsCarousel({ reviews }: { reviews: FeaturedReview[] }) {
  if (!reviews.length) return null;

  return (
    <section className="bg-surface-cream/50 py-16 md:py-24">
      <div className="container mx-auto px-4">
        <div className="mb-10 max-w-xl">
          <p className="text-sm font-medium text-muted-foreground">From the platform</p>
          <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-foreground md:text-4xl">
            What parents say
          </h2>
          <p className="mt-3 text-base text-muted-foreground">
            Real reviews from families who shop with us.
          </p>
        </div>
        <Carousel showArrows ariaLabel="Customer reviews">
          {reviews.map((review) => (
            <CarouselItem key={review.id}>
              <ReviewCard
                author={review.authorName ?? 'Happy Parent'}
                rating={review.rating}
                body={review.comment}
                date={new Date(review.createdAt).toLocaleDateString('en-IN', {
                  month: 'short',
                  year: 'numeric',
                })}
              />
            </CarouselItem>
          ))}
        </Carousel>
      </div>
    </section>
  );
}
