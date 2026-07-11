/** Hero choreography milestones (ms) — reserved for Milestone 3.2+ */
export const HERO_TIMELINE = {
  heroLoad: 0,
  ambientStart: 1000,
  clockStart: 2500,
  trainArrival: 6000,
  doorsOpen: 11000,
  platformReveal: 13000,
} as const;

export type HeroTimelineKey = keyof typeof HERO_TIMELINE;
