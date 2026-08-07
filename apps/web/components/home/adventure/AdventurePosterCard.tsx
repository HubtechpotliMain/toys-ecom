'use client';

import Link from 'next/link';
import Image from 'next/image';
import type { AdventureCampaignCard } from '@repo/types';
import { cn } from '@/lib/utils';
import { adventureImageSrc } from '@/components/home/adventure/adventure-utils';
import styles from '@/components/home/adventure/adventure.module.css';

export interface AdventurePosterCardProps {
  campaign: AdventureCampaignCard;
  preferImage: 'desktop' | 'mobile';
  priority?: boolean;
  className?: string;
  enableHover?: boolean;
  sizes?: string;
}

/**
 * Banner poster — lifestyle image + CTA button only.
 * Typography lives in the artwork; no headline/highlight overlays.
 */
export function AdventurePosterCard({
  campaign,
  preferImage,
  priority = false,
  className,
  enableHover = true,
  sizes = '(max-width: 639px) 78vw, 18vw',
}: AdventurePosterCardProps) {
  const src = adventureImageSrc(campaign, preferImage);
  const cta = campaign.ctaLabel?.trim() || 'Explore';
  const label = campaign.title?.trim() || cta;

  return (
    <Link
      href={campaign.href || '/explore'}
      aria-label={label}
      className={cn(styles.poster, enableHover && styles.posterHover, className)}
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
          <span className={styles.fallback} />
        )}
        <span className={styles.gradient} aria-hidden />
      </span>

      <span className={styles.ctaWrap}>
        <span className={styles.cta}>{cta}</span>
      </span>
    </Link>
  );
}
