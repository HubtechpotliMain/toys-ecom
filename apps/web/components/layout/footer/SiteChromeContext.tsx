'use client';

import { createContext, useContext } from 'react';
import type { SiteChromeConfig } from '@repo/types';
import { DEFAULT_SITE_CHROME } from '@repo/types';

export const SiteChromeContext = createContext<SiteChromeConfig>(DEFAULT_SITE_CHROME);

export function useSiteChrome() {
  return useContext(SiteChromeContext);
}
