import { memo } from 'react';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';

/** Reserved for window glow, highlights, and station nameplate */
export const StationDetailsLayer = memo(function StationDetailsLayer() {
  return <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.stationDetails} layer="stationDetails" />;
});
