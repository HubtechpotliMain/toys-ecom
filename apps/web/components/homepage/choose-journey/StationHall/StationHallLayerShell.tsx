/**
 * StationHallLayerShell
 *
 * Lightweight wrapper — identical to HeroLayerShell but namespaced for
 * the Station Hall so the two systems are fully independent.
 *
 * Usage:
 *   <StationHallLayerShell z={STATION_HALL_Z.sunGlow} label="sunGlow">
 *     ...
 *   </StationHallLayerShell>
 */

import { memo, type ReactNode } from 'react';

interface StationHallLayerShellProps {
  /** z-index value from station-hall-z.ts */
  z: number;
  /** Debug label (used as data-sh-layer attribute) */
  label: string;
  children?: ReactNode;
  className?: string;
}

export const StationHallLayerShell = memo(function StationHallLayerShell({
  z,
  label,
  children,
  className,
}: StationHallLayerShellProps) {
  return (
    <div
      data-sh-layer={label}
      aria-hidden
      className={['absolute inset-0 pointer-events-none overflow-hidden', className]
        .filter(Boolean)
        .join(' ')}
      style={{ zIndex: z }}
    >
      {children}
    </div>
  );
});
