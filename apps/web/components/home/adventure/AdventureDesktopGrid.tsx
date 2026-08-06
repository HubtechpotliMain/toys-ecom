'use client';

import type { AdventureCampaignCard } from '@repo/types';
import { AdventurePosterCard } from '@/components/home/adventure/AdventurePosterCard';
import styles from '@/components/home/adventure/adventure.module.css';

export function AdventureDesktopGrid({ campaigns }: { campaigns: AdventureCampaignCard[] }) {
  const items = campaigns.slice(0, 5);

  return (
    <div className={styles.desktopGrid} role="list">
      {items.map((campaign, i) => (
        <div key={campaign.id} className={styles.desktopCell} role="listitem">
          <AdventurePosterCard
            campaign={campaign}
            preferImage="desktop"
            priority={i === 0}
            enableHover
            sizes="(min-width: 1024px) 18vw, 20vw"
          />
        </div>
      ))}
    </div>
  );
}
