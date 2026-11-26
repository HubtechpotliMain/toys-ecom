import { cn } from '@/lib/utils';
import type { ProductCardSize } from './types';
import styles from './product-card.module.css';

interface ProductCardSkeletonProps {
  size?: ProductCardSize;
  /** The card variant this stands in for, so it takes exactly the same box. */
  variant?: 'boarding' | 'catalog' | 'list';
  className?: string;
}

/** Matches BoardingPassProductCard geometry so grids never shift on load. */
export function ProductCardSkeleton({ size = 'md', variant = 'boarding', className }: ProductCardSkeletonProps) {
  const sizeClass = size === 'sm' ? styles.cardSm : size === 'lg' ? styles.cardLg : undefined;

  return (
    <div
      className={cn(
        styles.card,
        variant === 'catalog' && styles.cardCatalog,
        variant === 'list' && styles.cardList,
        sizeClass,
        styles.skeleton,
        className,
      )}
      aria-hidden
    >
      <div className={cn(styles.media, styles.skeletonShimmer)} />
      <div className={styles.body}>
        <div className={cn(styles.skeletonLine, styles.skeletonShimmer)} style={{ width: '35%', height: 11 }} />
        <div className={cn(styles.skeletonLine, styles.skeletonShimmer)} style={{ width: '85%', height: 15, marginTop: 6 }} />
        <div className={cn(styles.skeletonLine, styles.skeletonShimmer)} style={{ width: '55%', height: 15 }} />
        <div className={cn(styles.skeletonLine, styles.skeletonShimmer)} style={{ width: '45%', height: 12, marginTop: 8 }} />
        <div className={cn(styles.skeletonLine, styles.skeletonShimmer)} style={{ width: '60%', height: 18, marginTop: 6 }} />
      </div>
      <div className={styles.actions}>
        <div className={cn(styles.skeletonLine, styles.skeletonShimmer)} style={{ height: 44, borderRadius: 6 }} />
      </div>
    </div>
  );
}

interface ProductGridSkeletonProps {
  count?: number;
  className?: string;
}

/** Grid-shaped skeleton — mirrors ProductGrid's column breakpoints exactly. */
export function ProductGridSkeleton({ count = 12, className }: ProductGridSkeletonProps) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 items-stretch gap-1.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-4 lg:gap-4',
        className,
      )}
    >
      {Array.from({ length: count }).map((_, i) => (
        <ProductCardSkeleton key={i} />
      ))}
    </div>
  );
}
