'use client';

import Link from 'next/link';
import type { AdventureCampaignCard } from '@repo/types';
import { cn } from '@/lib/utils';
import { adventureImageSrc } from '@/components/home/adventure/adventure-utils';
import styles from '@/components/home/adventure/adventure.module.css';
import { StoredImage } from '@/components/performance/StoredImage';

export interface AdventurePosterCardProps {
  campaign: AdventureCampaignCard;
  preferImage: 'desktop' | 'mobile';
  priority?: boolean;
  className?: string;
  enableHover?: boolean;
  sizes?: string;
}

/**
 * Campaign banner — edge-to-edge image, CTA floats over the artwork and
 * slides up from the bottom on hover instead of sitting in a fixed row.
 */
export function AdventurePosterCard({
  campaign,
  preferImage,
  priority = false,
  className,
  enableHover = true,
  sizes = '(max-width: 1023px) 80vw, 18vw',
}: AdventurePosterCardProps) {
  const src = adventureImageSrc(campaign, preferImage);
  const srcVariants =
    src && src === campaign.mobileImageUrl
      ? campaign.mobileImageUrlVariants
      : src && src === campaign.desktopImageUrl
        ? campaign.desktopImageUrlVariants
        : undefined;
  const rawCta = campaign.ctaLabel?.trim() ?? '';
  const showCta = rawCta.length > 0;
  const label = showCta
    ? `${rawCta}: ${campaign.title?.trim() || 'adventure'}`
    : campaign.title?.trim() || 'View adventure';

  return (
    <Link
      href={campaign.href || '/explore'}
      aria-label={label}
      className={cn(styles.poster, enableHover && styles.posterHover, className)}
    >
      <span className={styles.media} aria-hidden={!src}>
        {src ? (
          <StoredImage
            src={src}
            variants={srcVariants}
            alt=""
            priority={priority}
            sizes={sizes}
            className={styles.image}
            style={{ borderRadius: 0 }}
          />
        ) : (
          <span className={styles.fallback} />
        )}
        <span className={styles.mediaScrim} aria-hidden />

        {showCta ? (
          <span className={styles.ctaOverlay}>
            <span className={styles.cta}>
              {rawCta.replace(/\s*→\s*$/, '')}
              <span className={styles.ctaArrow} aria-hidden>
                →
              </span>
            </span>
          </span>
        ) : null}
      </span>
    </Link>
  );
}
