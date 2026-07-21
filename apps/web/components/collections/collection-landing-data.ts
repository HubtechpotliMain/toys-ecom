import { JOURNEY_PLATFORMS, type JourneyPlatform } from '@/components/home/journey/journey-data';

export interface CollectionLandingContent {
  slug: string;
  title: string;
  description: string;
  /** Present when this collection is a Journey platform */
  platformNumber?: string;
  /** Station signal line from the journey metaphor */
  signal?: string;
  /** Optional hero badge */
  badge?: string;
}

/** Richer landing copy for Journey platforms (hero, not card). */
const JOURNEY_LANDING_COPY: Record<
  string,
  Pick<CollectionLandingContent, 'description' | 'badge'>
> = {
  'little-explorers': {
    description: 'Educational toys designed to inspire curiosity and early learning.',
    badge: 'Featured Journey',
  },
  'creative-builders': {
    description: 'Building blocks, STEM kits, and endless creativity for young makers.',
    badge: 'Featured Journey',
  },
  'speed-garage': {
    description: 'Racing cars, RC vehicles, and high-speed adventures for thrill seekers.',
    badge: 'Featured Journey',
  },
  'collectors-club': {
    description: 'Premium collectibles, anime figures, and display treasures for serious fans.',
    badge: 'Featured Journey',
  },
};

function fromJourneyPlatform(platform: JourneyPlatform): CollectionLandingContent {
  const copy = JOURNEY_LANDING_COPY[platform.id];
  return {
    slug: platform.id,
    title: platform.title,
    description: copy?.description ?? platform.description,
    platformNumber: platform.number,
    signal: platform.signal,
    badge: copy?.badge,
  };
}

export function getJourneyLandingBySlug(slug: string): CollectionLandingContent | undefined {
  const platform = JOURNEY_PLATFORMS.find((p) => p.id === slug);
  return platform ? fromJourneyPlatform(platform) : undefined;
}

export function getAllJourneyLandings(): CollectionLandingContent[] {
  return JOURNEY_PLATFORMS.map(fromJourneyPlatform);
}

/**
 * Merge API collection fields with Journey platform metadata when available.
 * Journey identity (platform number, badge) wins; API name/description fill gaps.
 */
export function resolveCollectionLanding(
  slug: string,
  api?: { name: string; description: string | null } | null,
): CollectionLandingContent | null {
  const journey = getJourneyLandingBySlug(slug);

  if (!api && !journey) return null;

  if (journey && api) {
    return {
      ...journey,
      title: api.name || journey.title,
      description: api.description?.trim() || journey.description,
    };
  }

  if (journey) return journey;

  return {
    slug,
    title: api!.name,
    description: api!.description?.trim() || `Shop the ${api!.name} collection at Khilona Junction.`,
  };
}
