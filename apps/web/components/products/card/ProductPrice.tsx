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

/** Hierarchy: current → compare → OFF pill */
export function ProductPrice({
  price,
  compareAtPrice,
  discountPercent,
  className,
}: ProductPriceProps) {
  return (
    <div className={cn(styles.priceBlock, className)}>
      <span className={styles.priceCurrent}>{formatPrice(price)}</span>
      {compareAtPrice ? (
        <span className={styles.priceCompare}>{formatPrice(compareAtPrice)}</span>
      ) : null}
      {discountPercent != null && discountPercent > 0 ? (
        <span className={styles.priceDiscount}>{discountPercent}% OFF</span>
      ) : null}
    </div>
  );
}
