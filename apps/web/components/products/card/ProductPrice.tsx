'use client';

import { cn } from '@/lib/utils';
import { formatPrice } from '@/lib/format';
import styles from './product-card.module.css';

interface ProductPriceProps {
  price: string;
  compareAtPrice?: string | null;
  discountPercent?: number | null;
  className?: string;
}

/** Scan order: current + OFF badge, then struck compare */
export function ProductPrice({
  price,
  compareAtPrice,
  discountPercent,
  className,
}: ProductPriceProps) {
  return (
    <div className={cn(styles.priceBlock, className)}>
      <div className={styles.priceTop}>
        <span className={styles.priceCurrent}>{formatPrice(price)}</span>
        {discountPercent != null && discountPercent > 0 ? (
          <span className={styles.priceDiscount}>{discountPercent}% OFF</span>
        ) : null}
      </div>
      {compareAtPrice ? (
        <span className={styles.priceCompare}>{formatPrice(compareAtPrice)}</span>
      ) : null}
    </div>
  );
}
