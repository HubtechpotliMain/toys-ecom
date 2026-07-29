'use client';

import { TrainFront } from 'lucide-react';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductDispatchProps {
  eta: string;
  freeDelivery?: boolean;
  className?: string;
}

/** Railway-branded shipping row — personality without changing purchase CTAs */
export function ProductDispatch({ eta, freeDelivery = true, className }: ProductDispatchProps) {
  return (
    <div className={cn(styles.dispatch, className)}>
      <TrainFront className={styles.dispatchIcon} aria-hidden />
      <p className={styles.dispatchText}>
        <span className={styles.dispatchLabel}>Next Train Dispatch</span>
        <span className={styles.dispatchEta}>{eta}</span>
        {freeDelivery ? <span className={styles.dispatchFree}> · Free Delivery</span> : null}
      </p>
    </div>
  );
}
