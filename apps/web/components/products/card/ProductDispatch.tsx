'use client';

import { TrainFront } from 'lucide-react';
import { CardIcon } from './StarSprite';
import { cn } from '@/lib/utils';
import styles from './product-card.module.css';

interface ProductDispatchProps {
  eta: string;
  freeDelivery?: boolean;
  /** Stock / availability tone */
  tone?: 'default' | 'oos' | 'muted';
  className?: string;
}

const MAX_DISPATCH = 24;

function clampDispatch(text: string): string {
  const t = text.trim();
  if (t.length <= MAX_DISPATCH) return t;
  return `${t.slice(0, MAX_DISPATCH - 1)}…`;
}

/**
 * Trust row — whisper line with train icon; free delivery gets truck + green accent.
 * Max 24 chars for the ETA label; stock states never invent a second badge.
 */
export function ProductDispatch({
  eta,
  freeDelivery = false,
  tone = 'default',
  className,
}: ProductDispatchProps) {
  const raw = eta.trim();
  if (!raw) return null;

  const isStockState = /stock|sold|unavailable|coming|pre-?order/i.test(raw);
  const shipsLabel = isStockState
    ? clampDispatch(raw)
    : clampDispatch(raw.toLowerCase().startsWith('ship') ? raw : `Ships ${raw}`);

  const toneClass =
    tone === 'oos' ? styles.dispatchOos : tone === 'muted' ? styles.dispatchMuted : undefined;

  return (
    <p className={cn(styles.dispatch, className)}>
      <span className={cn(styles.dispatchItem, toneClass)}>
        {!isStockState ? (
          <TrainFront className={styles.dispatchIcon} aria-hidden strokeWidth={1.75} />
        ) : null}
        <span className={styles.dispatchText}>{shipsLabel}</span>
      </span>
      {/* Only for purchasable products: resolveDispatch already decided the
          product genuinely qualifies, so a sold-out card never shows it. */}
      {freeDelivery && tone === 'default' ? (
        <>
          <span className={styles.dispatchDot} aria-hidden>·</span>
          <span className={cn(styles.dispatchItem, styles.dispatchFree)}>
            <CardIcon name="truck" className={styles.dispatchIcon} />
            <span className={cn(styles.dispatchText, styles.dispatchFree)}>Free delivery</span>
          </span>
        </>
      ) : null}
    </p>
  );
}
