'use client';

import type { ReactNode } from 'react';
import { TrainArrivalProvider } from './TrainArrivalContext';

export function HomepageBannerProvider({
  trainEnabled,
  children,
}: {
  trainEnabled: boolean;
  children: ReactNode;
}) {
  return <TrainArrivalProvider trainEnabled={trainEnabled}>{children}</TrainArrivalProvider>;
}
