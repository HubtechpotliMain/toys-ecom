'use client';

import { createContext, useContext, type ReactNode } from 'react';
import type { SiteChromeConfig } from '@repo/types';
import { DEFAULT_SITE_CHROME } from '@repo/types';

export const SiteChromeContext = createContext<SiteChromeConfig>(DEFAULT_SITE_CHROME);

export function useSiteChrome() {
  return useContext(SiteChromeContext);
}

/** Client boundary — do not use Context.Provider directly from Server Components. */
export function SiteChromeProvider({
  value,
  children,
}: {
  value: SiteChromeConfig;
  children: ReactNode;
}) {
  return <SiteChromeContext.Provider value={value}>{children}</SiteChromeContext.Provider>;
}
