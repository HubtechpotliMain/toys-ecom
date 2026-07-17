/**
 * Public API for the Choose Your Journey section.
 *
 * Import paths:
 *   import { ChooseJourneySection } from '@/components/homepage/choose-journey';
 *   import type { JourneyPlatform } from '@/components/homepage/choose-journey';
 */

export { ChooseJourneySection } from './ChooseJourneySection';
export { PlatformCard } from './PlatformCard';
export { BoardJourneyButton } from './BoardJourneyButton';

// Station Hall environment — full layer system
export { StationHallBackground } from './StationHall';
export { STATION_HALL_Z, STATION_HALL_ASSETS_READY } from './StationHall';

export type {
  JourneyPlatform,
  ChooseJourneySectionData,
  ChooseJourneySectionProps,
  PlatformCardProps,
  BoardJourneyButtonProps,
  BackgroundStyle,
} from './types';

export { CHOOSE_JOURNEY_MOCK_DATA } from './constants';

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
