'use client';

import { cn } from '@/lib/utils';
import type { ProductCardBadgeKind } from './types';
import styles from './product-card.module.css';

const BADGE_LABELS: Record<string, string> = {
  bestseller: 'Bestseller',
  ai_pick: 'AI Pick',
  new_arrival: 'New',
  premium: 'Premium',
  collector: 'Collector',
};

interface ProductBadgeProps {
  kind: ProductCardBadgeKind;
  className?: string;
}

/** Compact 26px pill — never competes with the product image */
export function ProductBadge({ kind, className }: ProductBadgeProps) {
  const key = String(kind).toLowerCase().replace(/\s+/g, '_');
  const label =
    BADGE_LABELS[key] ??
    String(kind)
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());

  return <span className={cn(styles.badge, className)}>{label}</span>;
}
