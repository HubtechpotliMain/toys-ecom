'use client';

import { memo } from 'react';

import { useMediaQuery } from '@/hooks/use-media-query';

import type { ChooseJourneySectionProps } from './types';
import { CHOOSE_JOURNEY_MOCK_DATA } from './constants';
import { ChooseJourneyDesktop } from './ChooseJourneyDesktop';
import { ChooseJourneyMobile } from './ChooseJourneyMobile';
import { StationHallBackground } from './StationHall';

// ---------------------------------------------------------------------------
// Main section — parent picks desktop (`lg+`) or mobile
// ---------------------------------------------------------------------------

export const ChooseJourneySection = memo(function ChooseJourneySection({
  data,
}: ChooseJourneySectionProps) {
  const section = data ?? CHOOSE_JOURNEY_MOCK_DATA;
  const isDesktop = useMediaQuery('(min-width: 1024px)', false);

  if (!section.enabled) return null;

  const activePlatforms = [...section.platforms]
    .filter((p) => p.isActive)
    .sort((a, b) => a.displayOrder - b.displayOrder);

  return (
    <section
      aria-labelledby="choose-your-journey-heading"
      className="relative isolate overflow-hidden bg-[#eee5d7] max-lg:-mt-px"
    >
      <StationHallBackground />

      {isDesktop ? (
        <ChooseJourneyDesktop
          section={section}
          platforms={activePlatforms}
        />
      ) : (
        <ChooseJourneyMobile section={section} />
      )}
    </section>
  );
});
