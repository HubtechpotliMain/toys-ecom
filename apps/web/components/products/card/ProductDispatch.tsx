'use client';

import { TrainFront, Truck } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductDispatchProps {
  eta: string;
  freeDelivery?: boolean;
  className?: string;
}

/** Monochrome outlined icons — catalogue-grade, not emoji stickers */
export function ProductDispatch({ eta, freeDelivery = true, className }: ProductDispatchProps) {
  const shipsLabel = eta.toLowerCase().startsWith('ship') ? eta : `Ships ${eta}`;

  return (
    <p className={cn(styles.dispatch, className)}>
      <span className={styles.dispatchItem}>
        <TrainFront className={styles.dispatchIcon} aria-hidden strokeWidth={1.75} />
        {shipsLabel}
      </span>
      {freeDelivery ? (
        <>
          <span className={styles.dispatchDot} aria-hidden>
            •
          </span>
          <span className={styles.dispatchItem}>
            <Truck className={styles.dispatchIcon} aria-hidden strokeWidth={1.75} />
            Free Delivery
          </span>
        </>
      ) : null}
    </p>
  );
}
