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

/** Ink selling price; joy only for real discount — compare/discount omit when absent */
export function ProductPrice({
  price,
  compareAtPrice,
  discountPercent,
  className,
}: ProductPriceProps) {
  const showCompare =
    compareAtPrice != null &&
    compareAtPrice !== '' &&
    Number(compareAtPrice) > Number(price);
  const showDiscount = showCompare && discountPercent != null && discountPercent > 0;

  return (
    <div className={cn(styles.priceBlock, className)}>
      <span className={styles.priceCurrent}>{formatPrice(price)}</span>
      {showCompare ? (
        <span className={styles.priceCompare}>{formatPrice(compareAtPrice)}</span>
      ) : null}
      {showDiscount ? (
        <span className={styles.priceDiscount}>{discountPercent}% OFF</span>
      ) : null}
    </div>
  );
}
