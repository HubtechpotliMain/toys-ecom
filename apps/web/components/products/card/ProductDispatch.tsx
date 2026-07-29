'use client';

import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductDispatchProps {
  eta: string;
  freeDelivery?: boolean;
  className?: string;
}

/**
 * Railway brand as a whisper — one muted line, no container.
 * Example: 🚂 Dispatch Tomorrow • Free Delivery
 */
export function ProductDispatch({ eta, freeDelivery = true, className }: ProductDispatchProps) {
  const parts = [`Dispatch ${eta}`];
  if (freeDelivery) parts.push('Free Delivery');

  return (
    <p className={cn(styles.dispatch, className)}>
      <span className={styles.dispatchText} aria-label={parts.join(', ')}>
        <span aria-hidden>🚂 </span>
        {parts.join(' • ')}
      </span>
    </p>
  );
}
