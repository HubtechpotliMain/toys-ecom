'use client';

import { Flame, Sparkles, Trophy, Star, Tag } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ProductCardBadgeKind } from './types';
import styles from './product-card.module.css';

const BADGE_META: Record<
  string,
  { label: string; Icon: LucideIcon; tone: 'bestseller' | 'new' | 'sale' | 'default' }
> = {
  bestseller: { label: 'Bestseller', Icon: Flame, tone: 'bestseller' },
  ai_pick: { label: 'AI Pick', Icon: Sparkles, tone: 'default' },
  new_arrival: { label: 'New', Icon: Star, tone: 'new' },
  premium: { label: 'Premium', Icon: Trophy, tone: 'default' },
  collector: { label: 'Collector', Icon: Star, tone: 'default' },
  sale: { label: 'Sale', Icon: Tag, tone: 'sale' },
  limited: { label: 'Limited', Icon: Tag, tone: 'sale' },
};

const TONE_CLASS: Record<string, string | undefined> = {
  bestseller: styles.badgeBestseller,
  new: styles.badgeNew,
  sale: styles.badgeSale,
  default: undefined,
};

interface ProductBadgeProps {
  kind: ProductCardBadgeKind;
  className?: string;
}

/** Compact pill — one badge max; tone by kind (sale yellow, new green, bestseller orange) */
export function ProductBadge({ kind, className }: ProductBadgeProps) {
  const key = String(kind).toLowerCase().replace(/\s+/g, '_');
  const meta = BADGE_META[key] ?? {
    label: String(kind).replace(/_/g, ' '),
    Icon: Flame,
    tone: 'default' as const,
  };
  const Icon = meta.Icon;

  return (
    <span className={cn(styles.badge, TONE_CLASS[meta.tone], className)}>
      <Icon className={styles.badgeIcon} aria-hidden />
      <span>{meta.label}</span>
    </span>
  );
}
