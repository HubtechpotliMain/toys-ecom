'use client';

export type HeroPhase = 'idle' | 'heroLoad' | 'ambient' | 'clock' | 'train' | 'doors' | 'platform';

export interface HeroTimelineState {
  currentPhase: HeroPhase;
  isReady: boolean;
}

/** Placeholder timeline hook — animation wiring arrives in Milestone 3.2 */
export function useHeroTimeline(): HeroTimelineState {
  return {
    currentPhase: 'idle',
    isReady: true,
  };
}
