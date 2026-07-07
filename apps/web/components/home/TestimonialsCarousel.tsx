'use client';

import { ReviewCard } from '@repo/ui/patterns/review-card';
import { Carousel, CarouselItem } from '@repo/ui/carousel';
import { SectionHeader } from '@repo/ui/patterns/section-header';
import type { FeaturedReview } from '@/lib/api-types';

export function TestimonialsCarousel({ reviews }: { reviews: FeaturedReview[] }) {
  if (!reviews.length) return null;

  return (
    <section className="container mx-auto px-4 py-12">
      <SectionHeader title="What Parents Say" subtitle="Real reviews from our community" align="center" />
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
    </section>
  );
}
