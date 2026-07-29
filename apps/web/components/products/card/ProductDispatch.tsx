'use client';

import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductDispatchProps {
  eta: string;
  freeDelivery?: boolean;
  className?: string;
}

/** Compact railway whisper — no box, no border. Example: 🚂 Dispatch Tomorrow • Free Delivery */
export function ProductDispatch({ eta, freeDelivery = true, className }: ProductDispatchProps) {
  const parts = [`Dispatch ${eta}`];
  if (freeDelivery) parts.push('Free Delivery');
  const label = parts.join(' • ');

  return (
    <p className={cn(styles.dispatch, className)}>
      <span className={styles.dispatchEmoji} aria-hidden>
        🚂
      </span>
      <span className={styles.dispatchText}>{label}</span>
    </p>
  );
}
