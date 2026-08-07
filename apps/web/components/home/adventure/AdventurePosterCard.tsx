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
 * Full-bleed campaign banner — photography is the hero.
 * Only UI: bottom-center Explore pill. No titles, chips, or text overlays.
 */
export function AdventurePosterCard({
  campaign,
  preferImage,
  priority = false,
  className,
  enableHover = true,
  sizes = '(max-width: 1023px) 70vw, 18vw',
}: AdventurePosterCardProps) {
  const src = adventureImageSrc(campaign, preferImage);
  const cta = campaign.ctaLabel?.trim() || 'Explore';
  const label = `${cta}: ${campaign.title?.trim() || 'adventure'}`;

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
      </span>

      <span className={styles.ctaWrap}>
        <span className={styles.cta}>{cta}</span>
      </span>
    </Link>
  );
}
