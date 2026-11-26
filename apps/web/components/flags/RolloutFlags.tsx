'use client';

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { FLAGS_OFF, isFlagOn, readGuestIdCookie, type StorefrontFlag, type StorefrontFlagValues } from '@/lib/flags';

const RolloutFlagsContext = createContext<StorefrontFlagValues>(FLAGS_OFF);

/** Hands the flag values SiteChrome read from the API's public settings to every client component. */
export function RolloutFlagsProvider({ values, children }: { values: StorefrontFlagValues; children: ReactNode }) {
  return <RolloutFlagsContext.Provider value={values}>{children}</RolloutFlagsContext.Provider>;
}

/**
 * Is this feature on for this visitor?
 *
 * Fully `on` or `off` is known at once, on the server render too. A
 * percentage depends on the visitor's guest id, which a cached page cannot
 * know, so it is decided after mount: the first paint is always the "off"
 * experience and the feature switches on a moment later for visitors in the
 * rollout group. Callers must therefore make "off, then on" harmless (it is
 * for loading more products on scroll and for content below the fold).
 */
export function useRolloutFlag(flag: StorefrontFlag): boolean {
  const value = useContext(RolloutFlagsContext)[flag];
  const [bucketed, setBucketed] = useState(false);
  useEffect(() => {
    if (typeof value === 'number') setBucketed(isFlagOn(value, flag, readGuestIdCookie()));
  }, [value, flag]);
  return value === 'on' ? true : value === 'off' ? false : bucketed;
}
