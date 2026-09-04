'use client';

import { useEffect, useState } from 'react';

/**
 * Delays a rapidly-changing value until it settles.
 *
 * Admin search boxes put their raw input straight into a react-query key and
 * into the request itself, so typing "sharma" fired six API calls — each one an
 * unindexed ILIKE scan — and five of those results were discarded before they
 * arrived. Nothing in the admin app debounced anything.
 *
 * 300ms is below the threshold where a search box feels laggy and above typical
 * inter-keystroke time, so a normal word produces one request instead of one
 * per character.
 */
export function useDebouncedValue<T>(value: T, delayMs = 300): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);

  return debounced;
}
