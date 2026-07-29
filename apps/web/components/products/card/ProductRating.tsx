'use client';

import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductRatingProps {
  rating: number;
  reviewCount?: number | null;
  className?: string;
}

export function ProductRating({ rating, reviewCount, className }: ProductRatingProps) {
  const rounded = Math.round(rating * 10) / 10;
  const filled = Math.round(rating);

  return (
    <div className={cn(styles.rating, className)} aria-label={`Rated ${rounded} out of 5`}>
      <span className={styles.stars} aria-hidden>
        {Array.from({ length: 5 }, (_, i) => (
          <Star
            key={i}
            className={cn(styles.star, i < filled ? styles.starFilled : styles.starEmpty)}
          />
        ))}
      </span>
      <span className={styles.ratingText}>
        {rounded.toFixed(1)}
        {reviewCount != null && reviewCount > 0 ? (
          <span className={styles.reviewCount}>
            {' '}
            ({reviewCount.toLocaleString('en-IN')} Reviews)
          </span>
        ) : null}
      </span>
    </div>
  );
}
