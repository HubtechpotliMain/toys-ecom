/**
 * Semantic stacking order for Station Hall visual layers (low → high).
 *
 * Mirrors the Hero's hero-layer-z.ts pattern so the two sections
 * share the same mental model.
 *
 * Layer stack (bottom → top):
 *   BaseGradient → StationHallImage → SunGlow → Haze → Dust → Content
 */
export const STATION_HALL_Z = {
  /** CSS cream-to-warm-gold base gradient — always below everything */
  baseGradient: 1,
  /** Station hall artwork (AVIF/WebP image layer) */
  hallImage: 2,
  /** CSS radial sun-glow overlays */
  sunGlow: 3,
  /** Soft atmospheric haze — blurs the mid-ground slightly */
  haze: 4,
  /** Sunlit dust motes floating through the hall */
  dustParticles: 5,
  /** Top vignette + edge fades that frame the scene */
  vignette: 6,
  /** React content — heading + platform cards */
  content: 10,
} as const;
