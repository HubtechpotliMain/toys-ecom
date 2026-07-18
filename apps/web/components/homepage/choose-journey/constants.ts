/**
 * Temporary mock data for Choose Your Journey section.
 *
 * Replace this with a real API call when the Admin Panel
 * and content API are ready.  The shape matches
 * `ChooseJourneySectionData` exactly.
 */

import type { ChooseJourneySectionData, JourneyPlatform } from './types';

export const JOURNEY_PLATFORMS: JourneyPlatform[] = [
  {
    id: 'little-explorers',
    title: 'Little Explorers',
    alt: 'Platform 01 — Little Explorers toy collection',
    image: '/Platforms/Desktop%20platform%201%20webp.webp',
    href: '/collections/little-explorers',
    isActive: true,
    displayOrder: 1,
  },
  {
    id: 'speed-track',
    title: 'Speed Track',
    alt: 'Platform 02 — Speed Track toy collection',
    image: '/Platforms/desktop%20webp%20platform%202.webp',
    href: '/collections/speed-track',
    isActive: true,
    displayOrder: 2,
  },
  {
    id: 'fantasy-kingdom',
    title: 'Fantasy Kingdom',
    alt: 'Platform 03 — Fantasy Kingdom toy collection',
    image: '/Platforms/Desktop%20webp%203.webp',
    href: '/collections/fantasy-kingdom',
    isActive: true,
    displayOrder: 3,
  },
  {
    id: 'master-builders',
    title: 'Master Builders',
    alt: 'Platform 04 — Master Builders toy collection',
    image: '/Platforms/Desktop%20webp%20platform%204.webp',
    href: '/collections/master-builders',
    isActive: true,
    displayOrder: 4,
  },
];

export const CHOOSE_JOURNEY_MOCK_DATA: ChooseJourneySectionData = {
  id: 'choose-journey-section-v2',
  enabled: true,
  heading: 'Choose Your Journey',
  subtitle: 'Every platform leads to a different world of imagination.',
  backgroundStyle: 'warm-cream',
  platforms: JOURNEY_PLATFORMS,
};

/** Mobile production artwork — one complete card per row below `lg`. */
export const MOBILE_JOURNEY_PLATFORMS = [
  {
    image: '/Platforms/Mobile%20version/platform-01.webp',
    href: '/collections/little-explorers',
    alt: 'Platform 01 Little Explorers',
  },
  {
    image: '/Platforms/Mobile%20version/platform-02.webp',
    href: '/collections/speed-track',
    alt: 'Platform 02 Speed Track',
  },
  {
    image: '/Platforms/Mobile%20version/platform-03.webp',
    href: '/collections/fantasy-kingdom',
    alt: 'Platform 03 Fantasy Kingdom',
  },
  {
    image: '/Platforms/Mobile%20version/platform-04.webp',
    href: '/collections/master-builders',
    alt: 'Platform 04 Master Builders',
  },
] as const;
