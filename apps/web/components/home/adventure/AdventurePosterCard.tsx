'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { AdventureCampaignCard } from '@repo/types';
import { cn } from '@/lib/utils';
import {
  adventureImageSrc,
  resolveAdventureCopy,
} from '@/components/home/adventure/adventure-utils';
import styles from '@/components/home/adventure/adventure.module.css';

export interface AdventurePosterCardProps {
  campaign: AdventureCampaignCard;
  preferImage: 'desktop' | 'mobile';
  priority?: boolean;
  className?: string;
  /** When false, skip hover lift (mobile carousel controls scale) */
  enableHover?: boolean;
  sizes?: string;
}

/**
 * Campaign poster — entire card is the CTA.
 * Soft bottom gradient · editorial type · spark highlight · no badges/icons.
 */
export function AdventurePosterCard({
  campaign,
  preferImage,
  priority = false,
  className,
  enableHover = true,
  sizes = '(max-width: 639px) 78vw, 18vw',
}: AdventurePosterCardProps) {
  const { headline, highlight, subtitle } = resolveAdventureCopy(campaign);
  const src = adventureImageSrc(campaign, preferImage);
  const accent = campaign.accentColor?.trim() || '#FFD400';
  const overlay = Math.min(0.75, Math.max(0.4, campaign.overlayOpacity || 0.55));
  const pos =
    campaign.textPosition === 'center'
      ? styles.copyCenter
      : campaign.textPosition === 'bottom'
        ? styles.copyBottom
        : styles.copyTop;

  return (
    <Link
      href={campaign.href || '/explore'}
      aria-label={[headline, highlight, subtitle].filter(Boolean).join(' — ') || 'Explore adventure'}
      className={cn(
        styles.poster,
        enableHover && styles.posterHover,
        className,
      )}
    >
      <span className={styles.media} aria-hidden={!src}>
        {src ? (
          <Image
            src={src}
            alt=""
            fill
            priority={priority}
            sizes={sizes}
            className={styles.image}
          />
        ) : (
          <span
            className={styles.fallback}
            style={{
              background: `linear-gradient(165deg, ${accent}66 0%, #F5F1E8 55%, #FAF6EE 100%)`,
            }}
          />
        )}
        <span
          className={styles.gradient}
          style={{
            background: `linear-gradient(180deg, transparent 42%, rgba(17, 24, 39, ${overlay * 0.75}) 78%, rgba(17, 24, 39, ${Math.min(0.88, overlay + 0.15)}) 100%)`,
          }}
        />
      </span>

      <span className={cn(styles.copy, pos)}>
        <span className={styles.headline}>{headline}</span>
        {highlight ? (
          <span className={styles.highlight} style={{ color: accent }}>
            {highlight}
          </span>
        ) : null}
        {subtitle ? <span className={styles.subtitle}>{subtitle}</span> : null}
      </span>
    </Link>
  );
}
