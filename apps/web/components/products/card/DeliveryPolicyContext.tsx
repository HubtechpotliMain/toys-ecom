'use client';

import { createContext, useContext, type ReactNode } from 'react';

/**
 * The store's free-delivery threshold, read once per render by SiteChrome from
 * the API's public settings and handed to every product card.
 *
 * `null` means the threshold could not be read. Cards then make NO delivery
 * claim at all — a missing number must never turn into "Free".
 */
const DeliveryPolicyContext = createContext<number | null>(null);

export function DeliveryPolicyProvider({
  freeDeliveryThreshold,
  children,
}: {
  freeDeliveryThreshold: number | null;
  children: ReactNode;
}) {
  return <DeliveryPolicyContext.Provider value={freeDeliveryThreshold}>{children}</DeliveryPolicyContext.Provider>;
}

export function useFreeDeliveryThreshold(): number | null {
  return useContext(DeliveryPolicyContext);
}
