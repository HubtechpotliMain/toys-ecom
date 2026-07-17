/**
 * Temporary mock data for Choose Your Journey section.
 *
 * Replace this with a real API call when the Admin Panel
 * and content API are ready.  The shape matches
 * `ChooseJourneySectionData` exactly.
 */

import type { ChooseJourneySectionData } from './types';

export const CHOOSE_JOURNEY_MOCK_DATA: ChooseJourneySectionData = {
  id: 'choose-journey-section-v1',
  enabled: true,
  heading: 'Choose Your Journey',
  subtitle: 'Every platform leads to a different world of imagination.',
  backgroundStyle: 'warm-cream',
  platforms: [
    {
      id: 'little-explorers',
      platformNumber: '01',
      title: 'Little Explorers',
      description: 'Learning toys...',
      badgeImage: {
        webp: '/choose-journey-bg/platform%20badge/platform%201%20webp.webp',
        png: '/choose-journey-bg/platform%20badge/platform%201%20png.png',
      },
      buttonText: 'Board Journey',
      href: '/collections/little-explorers',
      isActive: true,
      displayOrder: 1,
    },
    {
      id: 'speed-track',
      platformNumber: '02',
      title: 'Speed Track',
      description: 'Cars and racing...',
      badgeImage: {
        webp: '/choose-journey-bg/platform%20badge/platform%202%20webp.webp',
        png: '/choose-journey-bg/platform%20badge/platform%202%20png.png',
      },
      buttonText: 'Board Journey',
      href: '/collections/speed-track',
      isActive: true,
      displayOrder: 2,
    },
    {
      id: 'fantasy-kingdom',
      platformNumber: '03',
      title: 'Fantasy Kingdom',
      description: 'Magical adventures...',
      badgeImage: {
        webp: '/choose-journey-bg/platform%20badge/platform%203%20webp.webp',
        png: '/choose-journey-bg/platform%20badge/platform%203%20png.png',
      },
      buttonText: 'Board Journey',
      href: '/collections/fantasy-kingdom',
      isActive: true,
      displayOrder: 3,
    },
    {
      id: 'master-builders',
      platformNumber: '04',
      title: 'Master Builders',
      description: 'Construction toys...',
      badgeImage: {
        webp: '/choose-journey-bg/platform%20badge/platform%204%20webp.webp',
        png: '/choose-journey-bg/platform%20badge/platform%204%20png.png',
      },
      buttonText: 'Board Journey',
      href: '/collections/master-builders',
      isActive: true,
      displayOrder: 4,
    },
  ],
};
