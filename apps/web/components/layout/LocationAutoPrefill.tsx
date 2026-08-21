'use client';

import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { accountApi } from '@/lib/api';
import { queryKeys } from '@/lib/query-keys';
import { useAuth } from '@/hooks/use-auth';
import { useLocationStore } from '@/stores/location-store';

/**
 * Renders nothing — silently prefills the site-wide delivery location from a signed-in
 * customer's default address, once, the first time we can determine both:
 *   1. the location store has finished reading localStorage (`hasHydrated`), and
 *   2. the customer has no location already saved (never overrides a manual choice, even one
 *      made while signed out — an explicit customer pick always wins).
 * Never blocks browsing or shows loading/error UI; a failed address fetch just leaves the
 * customer prompted to enter a pincode manually, same as a guest.
 */
export function LocationAutoPrefill() {
  const { isAuthenticated, token, hasHydrated: authHydrated } = useAuth();
  const location = useLocationStore((s) => s.location);
  const hasHydrated = useLocationStore((s) => s.hasHydrated);
  const setLocation = useLocationStore((s) => s.setLocation);

  const shouldFetch = authHydrated && isAuthenticated && hasHydrated && !location;

  const { data: addresses } = useQuery({
    queryKey: queryKeys.addresses,
    queryFn: async () => (await accountApi.getAddresses(token ?? '')).data ?? [],
    enabled: shouldFetch,
    staleTime: 5 * 60 * 1000,
  });

  useEffect(() => {
    if (!shouldFetch || !addresses?.length) return;
    const pick = addresses.find((a) => a.isDefault) ?? addresses[0];
    if (!pick?.postalCode) return;
    setLocation(
      { pincode: pick.postalCode, city: pick.city, state: pick.state, district: null },
      'account_default',
    );
  }, [shouldFetch, addresses, setLocation]);

  return null;
}
