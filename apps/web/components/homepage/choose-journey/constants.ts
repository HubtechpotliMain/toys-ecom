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
      description: 'Learning toys that inspire creativity, curiosity and wonder in young minds.',
      illustration: '/illustrations/little-explorers.svg',
      buttonText: 'Board Journey',
      href: '/collections/little-explorers',
      isActive: true,
      displayOrder: 1,
    },
    {
      id: 'speed-track',
      platformNumber: '02',
      title: 'Speed Track',
      description: 'Racing cars, RC vehicles and high-octane adventures that get hearts racing.',
      illustration: '/illustrations/speed-track.svg',
      buttonText: 'Board Journey',
      href: '/collections/speed-track',
      isActive: true,
      displayOrder: 2,
    },
    {
      id: 'master-builders',
      platformNumber: '03',
      title: 'Master Builders',
      description: 'STEM kits, building blocks and construction sets for tomorrow\'s engineers.',
      illustration: '/illustrations/master-builders.svg',
      buttonText: 'Board Journey',
      href: '/collections/master-builders',
      isActive: true,
      displayOrder: 3,
    },
    {
      id: 'fantasy-kingdom',
      platformNumber: '04',
      title: 'Fantasy Kingdom',
      description: 'Dolls, role play and magical worlds where every story comes alive.',
      illustration: '/illustrations/fantasy-kingdom.svg',
      buttonText: 'Board Journey',
      href: '/collections/fantasy-kingdom',
      isActive: true,
      displayOrder: 4,
    },
  ],
};
