'use client';

import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

/** Subtle gold railway-track divider — Khilona Junction brand mark */
export function RailwayDivider({ className }: { className?: string }) {
  return (
    <div className={cn(styles.divider, className)} role="presentation" aria-hidden>
      <span className={styles.dividerRail} />
      <span className={styles.dividerEngine} />
      <span className={styles.dividerRail} />
    </div>
  );
}
