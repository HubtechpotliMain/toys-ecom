'use client';

import type { AdventureCampaignCard } from '@repo/types';
import { AdventurePosterCard } from '@/components/home/adventure/AdventurePosterCard';
import { cn } from '@/lib/utils';
import styles from '@/components/home/adventure/adventure.module.css';

function desktopEmphasis(index: number, total: number): string {
  if (total < 3) return styles.desktopCellCenter ?? '';
  const mid = Math.floor((total - 1) / 2);
  const dist = Math.abs(index - mid);
  if (dist === 0) return styles.desktopCellCenter ?? '';
  if (dist === 1) return styles.desktopCellNear ?? '';
  return styles.desktopCellFar ?? '';
}

export function AdventureDesktopGrid({ campaigns }: { campaigns: AdventureCampaignCard[] }) {
  const items = campaigns.slice(0, 5);

  return (
    <div className={styles.desktopGrid} role="list">
      {items.map((campaign, i) => (
        <div
          key={campaign.id}
          className={cn(styles.desktopCell, desktopEmphasis(i, items.length))}
          role="listitem"
        >
          <AdventurePosterCard
            campaign={campaign}
            preferImage="desktop"
            priority={i === Math.floor((items.length - 1) / 2)}
            enableHover
            sizes="(min-width: 1024px) 18vw, 20vw"
          />
        </div>
      ))}
    </div>
  );
}
