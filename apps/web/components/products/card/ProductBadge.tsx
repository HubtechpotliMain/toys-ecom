'use client';

import { Flame, Sparkles, Trophy, Star } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ProductCardBadgeKind } from './types';
import styles from './product-card.module.css';

const BADGE_META: Record<string, { label: string; Icon: LucideIcon }> = {
  bestseller: { label: 'Bestseller', Icon: Flame },
  ai_pick: { label: 'AI Pick', Icon: Sparkles },
  new_arrival: { label: 'New', Icon: Star },
  premium: { label: 'Premium', Icon: Trophy },
  collector: { label: 'Collector', Icon: Star },
};

interface ProductBadgeProps {
  kind: ProductCardBadgeKind;
  className?: string;
}

/** Compact 28px pill — no entrance animation (badge stays quiet) */
export function ProductBadge({ kind, className }: ProductBadgeProps) {
  const key = String(kind).toLowerCase().replace(/\s+/g, '_');
  const meta = BADGE_META[key] ?? {
    label: String(kind).replace(/_/g, ' '),
    Icon: Flame,
  };
  const Icon = meta.Icon;

  return (
    <span className={cn(styles.badge, className)}>
      <Icon className={styles.badgeIcon} aria-hidden />
      <span>{meta.label}</span>
    </span>
  );
}
