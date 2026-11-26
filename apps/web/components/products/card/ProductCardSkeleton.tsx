import { cn } from '@/lib/utils';
import type { ProductCardSize } from './types';
import styles from './product-card.module.css';

interface ProductCardSkeletonProps {
  size?: ProductCardSize;
  /** The card variant this stands in for, so it takes exactly the same box. */
  variant?: 'boarding' | 'catalog' | 'list';
  /** Holds a place without the moving shimmer (see `.skeletonQuiet`). */
  quiet?: boolean;
  className?: string;
}

/**
 * A placeholder with the product card's own rows.
 *
 * It is built from the SAME elements and classes as the card (brand line,
 * title, the age / stars row, price, stock line, button), each
 * holding a blank instead of text. Its height therefore follows the card's
 * CSS at every screen width by construction, and the number of title lines
 * follows the placeholder's own width, as a real product name does (see
 * `.skeletonTitleLine` in the stylesheet). The earlier version drew bars
 * of fixed pixel heights that had to be re-tuned by hand whenever the card
 * changed: it was 26px too tall on desktop, then 20px too short everywhere
 * once the card gained its age row (measured, 26 Nov 2026).
 */
export function ProductCardSkeleton({ size = 'md', variant = 'boarding', quiet = false, className }: ProductCardSkeletonProps) {
  const sizeClass = size === 'sm' ? styles.cardSm : size === 'lg' ? styles.cardLg : undefined;
  const bar = cn(styles.skeletonRow, styles.skeletonShimmer);
  const inline = (width: string | number) => ({ display: 'inline-block', width });

  return (
    <div
      className={cn(
        styles.card,
        variant === 'catalog' && styles.cardCatalog,
        variant === 'list' && styles.cardList,
        sizeClass,
        styles.skeleton,
        quiet && styles.skeletonQuiet,
        className,
      )}
      aria-hidden
    >
      <div className={cn(styles.media, styles.skeletonShimmer)} />
      <div className={styles.body}>
        <p className={cn(styles.brand, bar)} style={{ width: '35%' }}>
          &nbsp;
        </p>
        <h3 className={styles.title}>
          <span className={cn(styles.skeletonTitleLine, bar)} style={{ width: '90%' }}>
            &nbsp;
          </span>
          <span className={cn(styles.skeletonTitleLine, bar)} style={{ width: '70%' }}>
            &nbsp;
          </span>
          <span className={cn(styles.skeletonTitleLine, styles.skeletonTitleLineThird, bar)} style={{ width: '40%' }}>
            &nbsp;
          </span>
          <span className={cn(styles.skeletonTitleLine, styles.skeletonTitleLineFourth, bar)} style={{ width: '25%' }}>
            &nbsp;
          </span>
        </h3>
        <div className={styles.metaRow}>
          <p className={cn(styles.metaLine, bar)} style={{ width: '30%' }}>
            &nbsp;
          </p>
        </div>
        <div className={cn(styles.priceBlock, styles.skeletonPrice)}>
          <span className={cn(styles.priceCurrent, bar)} style={inline('45%')}>
            &nbsp;
          </span>
        </div>
        <p className={styles.dispatch}>
          <span className={styles.dispatchItem}>
            <span className={cn(styles.dispatchText, bar)} style={inline(64)}>
              &nbsp;
            </span>
          </span>
        </p>
      </div>
      <div className={styles.actions}>
        {/* 32px: the real button's height where a tile shows one. */}
        <div className={cn(styles.skeletonLine, styles.skeletonShimmer)} style={{ height: 32, borderRadius: 4 }} />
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
