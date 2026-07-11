import { memo } from 'react';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';

/** Reserved for animated clock hands and whistle sync */
export const ClockLayer = memo(function ClockLayer() {
  return <HeroLayerShell zIndex={HERO_LAYER_Z_INDEX.clock} layer="clock" />;
});
