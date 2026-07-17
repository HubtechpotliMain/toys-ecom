/**
 * Station Hall environment — public API.
 *
 * Consumers only need the top-level orchestrator:
 *   import { StationHallBackground } from '@/components/homepage/choose-journey/StationHall';
 *
 * Individual layers are exported for testing and Storybook isolation.
 */

export { StationHallBackground }              from './StationHallBackground';
export { StationHallLayerShell }              from './StationHallLayerShell';
export { StationHallBaseLayer }               from './StationHallBaseLayer';
export { StationHallImageLayer }              from './StationHallImageLayer';
export { StationHallWarmOverlay }             from './StationHallWarmOverlay';
export { StationHallSunGlowLayer }            from './StationHallSunGlowLayer';
export { StationHallHazeLayer }               from './StationHallHazeLayer';
export { StationHallDustLayer }                from './StationHallDustVignetteLayers';
export { StationHallVignetteLayer }            from './StationHallVignetteLayer';

export { STATION_HALL_Z }                     from './station-hall-z';
export { STATION_HALL_PATHS, STATION_HALL_ASSETS_READY } from './station-hall-image.constants';
export { STATION_DUST_FIELD }                 from './station-hall-dust.data';
export type { StationDustSpec, DustBreakpoint, DustDepth } from './station-hall-dust.data';
