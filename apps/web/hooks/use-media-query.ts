'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';

function subscribeMedia(query: string, onChange: () => void) {
  const mq = window.matchMedia(query);
  mq.addEventListener('change', onChange);
  return () => mq.removeEventListener('change', onChange);
}

export function useMediaQuery(query: string, fallback = false): boolean {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return useSyncExternalStore(
    (onChange) => subscribeMedia(query, onChange),
    // Client snapshot: return fallback until after first paint to match server HTML
    () => (mounted ? window.matchMedia(query).matches : fallback),
    // Server snapshot
    () => fallback,
  );
}
