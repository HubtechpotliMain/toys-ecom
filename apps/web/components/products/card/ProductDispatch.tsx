'use client';

import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductDispatchProps {
  eta: string;
  freeDelivery?: boolean;
  className?: string;
}

/** 🚂 Ships Tomorrow · 🚚 Free Delivery */
export function ProductDispatch({ eta, freeDelivery = true, className }: ProductDispatchProps) {
  const shipsLabel = eta.toLowerCase().startsWith('ship') ? eta : `Ships ${eta}`;

  return (
    <p className={cn(styles.dispatch, className)}>
      <span className={styles.dispatchItem}>
        <span className={styles.dispatchEmoji} aria-hidden>
          🚂
        </span>
        {shipsLabel}
      </span>
      {freeDelivery ? (
        <>
          <span className={styles.dispatchDot} aria-hidden>
            •
          </span>
          <span className={styles.dispatchItem}>
            <span className={styles.dispatchEmoji} aria-hidden>
              🚚
            </span>
            Free Delivery
          </span>
        </>
      ) : null}
    </p>
  );
}
