'use client';

import { cn } from '@/lib/utils';
import type { ProductCardBadgeKind } from './types';
import styles from './product-card.module.css';

/** One-word sticker labels — future kinds map here without new chrome */
const BADGE_META: Record<string, { label: string; tone: 'bestseller' | 'new' | 'sale' | 'trending' | 'default' }> =
  {
    bestseller: { label: 'Bestseller', tone: 'bestseller' },
    trending: { label: 'Trending', tone: 'trending' },
    ai_pick: { label: 'AI Pick', tone: 'default' },
    new_arrival: { label: 'New', tone: 'new' },
    premium: { label: 'Premium', tone: 'default' },
    collector: { label: 'Rare', tone: 'default' },
    sale: { label: 'Sale', tone: 'sale' },
    limited: { label: 'Limited', tone: 'sale' },
    gift: { label: 'Gift', tone: 'default' },
    gift_eligible: { label: 'Gift', tone: 'default' },
    bundle: { label: 'Bundle', tone: 'default' },
    personalization: { label: 'Yours', tone: 'default' },
  };

const TONE_CLASS: Record<string, string | undefined> = {
  bestseller: styles.badgeBestseller,
  trending: styles.badgeTrending,
  new: styles.badgeNew,
  sale: styles.badgeSale,
  default: undefined,
};

interface ProductBadgeProps {
  kind: ProductCardBadgeKind;
  className?: string;
}

function oneWordLabel(raw: string): string {
  const cleaned = raw.replace(/_/g, ' ').trim();
  const first = cleaned.split(/\s+/)[0] ?? cleaned;
  return first.slice(0, 12);
}

/** One badge max; sticker tone by kind (sale = joy, new = forest, default = ink) */
export function ProductBadge({ kind, className }: ProductBadgeProps) {
  const key = String(kind).toLowerCase().replace(/\s+/g, '_');
  const meta = BADGE_META[key] ?? {
    label: oneWordLabel(String(kind)),
    tone: 'default' as const,
  };

  return (
    <span className={cn(styles.badge, TONE_CLASS[meta.tone], className)}>{meta.label}</span>
  );
}
