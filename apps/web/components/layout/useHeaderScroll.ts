'use client';

import { useSyncExternalStore } from 'react';

const SCROLL_THRESHOLD = 12;

function subscribe(onStoreChange: () => void) {
  window.addEventListener('scroll', onStoreChange, { passive: true });
  return () => window.removeEventListener('scroll', onStoreChange);
}

function getSnapshot() {
  return window.scrollY > SCROLL_THRESHOLD;
}

function getServerSnapshot() {
  return false;
}

export function useHeaderScroll() {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}
