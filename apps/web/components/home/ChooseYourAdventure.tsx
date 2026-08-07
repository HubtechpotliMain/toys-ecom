'use client';

import Link from 'next/link';
import type { AdventureCampaignCard, AdventureSectionPayload } from '@repo/types';
import { DEFAULT_ADVENTURE_SECTION_CONFIG } from '@repo/types';
import { AdventureDesktopGrid } from '@/components/home/adventure/AdventureDesktopGrid';
import { AdventureMobileCarousel } from '@/components/home/adventure/AdventureMobileCarousel';
import styles from '@/components/home/adventure/adventure.module.css';

/**
 * Choose Your Adventure — premium campaign gallery.
 * Photography-first · sharp corners · desktop center emphasis · mobile 80/10/10 peek.
 */
export function ChooseYourAdventure({ data }: { data: AdventureSectionPayload | null }) {
  const config = data?.enabled
    ? data
    : data
      ? { ...data, enabled: false }
      : { ...DEFAULT_ADVENTURE_SECTION_CONFIG, campaigns: [] as AdventureCampaignCard[] };

  if (!config.enabled) return null;
  const campaigns = (config.campaigns ?? []).slice(0, 12);
  if (!campaigns.length) return null;

  return (
    <section className={styles.section} aria-labelledby="choose-your-adventure-heading">
      <div className={styles.sectionGlow} aria-hidden />
      <div className={styles.sectionBlueprint} aria-hidden />

      <div className={styles.inner}>
        <header className={styles.header}>
          <div className={styles.headerLead}>
            <p className={styles.eyebrow}>
              <span className={styles.eyebrowSignal} aria-hidden />
              Play Collections
            </p>
            <h2 id="choose-your-adventure-heading" className={styles.heading}>
              {config.heading}
            </h2>
            {config.subtitle ? (
              <p className={styles.sectionSubtitle}>{config.subtitle}</p>
            ) : (
              <p className={styles.sectionSubtitle}>
                Discover toys that match every imagination.
              </p>
            )}
          </div>
          <Link href={config.viewAllHref || '/explore'} className={styles.viewAll}>
            {config.viewAllLabel || 'View All'}
          </Link>
        </header>

        <AdventureMobileCarousel campaigns={campaigns} autoplay />
        <AdventureDesktopGrid campaigns={campaigns} />
      </div>
    </section>
  );
}
