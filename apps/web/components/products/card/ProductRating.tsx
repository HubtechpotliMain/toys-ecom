'use client';

import { cn } from '@/lib/utils';
import { STAR_SYMBOL_ID } from './StarSprite';
import styles from './product-card.module.css';

interface ProductRatingProps {
  rating: number;
  reviewCount?: number | null;
  className?: string;
}

const STARS = [0, 1, 2, 3, 4] as const;

export function ProductRating({ rating, reviewCount, className }: ProductRatingProps) {
  const rounded = Math.round(rating * 10) / 10;
  const filled = Math.round(rating);

  return (
    <div className={cn(styles.rating, className)} aria-label={`Rated ${rounded} out of 5`}>
      <span className={styles.stars} aria-hidden>
        {STARS.map((i) => (
          <svg
            key={i}
            viewBox="0 0 24 24"
            className={cn(styles.star, i < filled ? styles.starFilled : styles.starEmpty)}
          >
            <use href={`#${STAR_SYMBOL_ID}`} />
          </svg>
        ))}
      </span>
      <span className={styles.ratingText}>
        {rounded.toFixed(1)}
        {reviewCount != null && reviewCount > 0 ? (
          <span className={styles.reviewCount}>
            {' '}
            ({reviewCount.toLocaleString('en-IN')})
          </span>
        ) : null}
      </span>
    </div>
  );
}
