import { Star } from 'lucide-react';
import { cn } from '../lib/utils';

export interface RatingStarsProps {
  rating: number;
  max?: number;
  size?: 'sm' | 'md';
  className?: string;
}

export function RatingStars({ rating, max = 5, size = 'sm', className }: RatingStarsProps) {
  const iconClass = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  return (
    <div className={cn('flex items-center gap-0.5', className)} aria-label={`${rating} out of ${max} stars`}>
      {Array.from({ length: max }).map((_, i) => (
        <Star
          key={i}
          className={cn(
            iconClass,
            i < Math.round(rating) ? 'fill-spark-500 text-spark-500' : 'text-muted-foreground/40',
          )}
        />
      ))}
    </div>
  );
}
