'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Flame, Sparkles, TrainFront, Trophy, Star } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ProductCardBadgeKind } from './types';
import styles from './product-card.module.css';

const BADGE_META: Record<
  string,
  { label: string; Icon: LucideIcon }
> = {
  bestseller: { label: 'Bestseller', Icon: Flame },
  ai_pick: { label: 'AI Pick', Icon: Sparkles },
  new_arrival: { label: 'New Arrival', Icon: TrainFront },
  premium: { label: 'Premium', Icon: Trophy },
  collector: { label: 'Collector Edition', Icon: Star },
};

interface ProductBadgeProps {
  kind: ProductCardBadgeKind;
  className?: string;
}

export function ProductBadge({ kind, className }: ProductBadgeProps) {
  const shouldReduceMotion = useReducedMotion();
  const key = String(kind).toLowerCase().replace(/\s+/g, '_');
  const meta = BADGE_META[key] ?? {
    label: String(kind).replace(/_/g, ' '),
    Icon: Flame,
  };
  const Icon = meta.Icon;

  return (
    <motion.span
      className={cn(styles.badge, className)}
      initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
    >
      <Icon className={styles.badgeIcon} aria-hidden />
      <span>{meta.label}</span>
    </motion.span>
  );
}
