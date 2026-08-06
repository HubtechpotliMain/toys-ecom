import type { AdventureCampaignCard } from '@repo/types';

export interface AdventureCopy {
  headline: string;
  highlight: string | null;
  subtitle: string | null;
}

/** Headline + spark keyword — badge is highlight; legacy multi-line title last line falls back */
export function resolveAdventureCopy(campaign: AdventureCampaignCard): AdventureCopy {
  const lines = campaign.title
    .split(/\n|\\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const highlightFromBadge = campaign.badge?.trim() || null;

  if (highlightFromBadge) {
    return {
      headline: (lines.join(' ') || campaign.title).trim(),
      highlight: highlightFromBadge.slice(0, 40),
      subtitle: campaign.subtitle?.trim() || null,
    };
  }

  if (lines.length > 1) {
    return {
      headline: lines.slice(0, -1).join(' '),
      highlight: lines[lines.length - 1] ?? null,
      subtitle: campaign.subtitle?.trim() || null,
    };
  }

  return {
    headline: lines[0] || campaign.title,
    highlight: null,
    subtitle: campaign.subtitle?.trim() || null,
  };
}

export function adventureImageSrc(
  campaign: AdventureCampaignCard,
  prefer: 'desktop' | 'mobile',
): string | null {
  if (prefer === 'mobile') {
    return campaign.mobileImageUrl || campaign.desktopImageUrl || null;
  }
  return campaign.desktopImageUrl || campaign.mobileImageUrl || null;
}

export const ADVENTURE_MOTION = {
  duration: 0.3,
  spring: { type: 'spring' as const, stiffness: 280, damping: 28, mass: 0.8 },
  easeOut: [0.4, 0, 0.2, 1] as const,
};
