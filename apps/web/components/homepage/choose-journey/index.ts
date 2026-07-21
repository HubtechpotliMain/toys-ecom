/**
 * Public API for the Choose Your Journey section.
 *
 * Import paths:
 *   import { ChooseJourneySection } from '@/components/homepage/choose-journey';
 *   import type { JourneyPlatform } from '@/components/homepage/choose-journey';
 */

export { ChooseJourneySection } from './ChooseJourneySection';
export { ChooseJourneyDesktop } from './ChooseJourneyDesktop';
export { ChooseJourneyMobile } from './ChooseJourneyMobile';
export { PlatformCard } from './PlatformCard';

// Station Hall environment — full layer system
export { StationHallBackground } from './StationHall';
export { STATION_HALL_Z, STATION_HALL_ASSETS_READY } from './StationHall';

export type {
  JourneyPlatform,
  ChooseJourneySectionData,
  ChooseJourneySectionProps,
  PlatformCardProps,
  BackgroundStyle,
} from './types';

export {
  CHOOSE_JOURNEY_MOCK_DATA,
  JOURNEY_PLATFORMS,
  MOBILE_JOURNEY_PLATFORMS,
} from './constants';

export {
  sectionVariants,
  headingVariants,
  subtitleVariants,
  gridVariants,
  cardVariants,
  platformNumberVariants,
  reducedMotionCardVariants,
  reducedMotionHeadingVariants,
  CARD_HOVER_MOTION,
} from './animations';
