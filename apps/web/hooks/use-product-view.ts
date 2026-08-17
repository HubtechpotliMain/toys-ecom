'use client';

import { useCallback, useSyncExternalStore } from 'react';

const STORAGE_KEY = 'khilona-product-view';
const CHANGE_EVENT = 'khilona-product-view-change';

export type ProductView = 'grid' | 'list';

function readStored(): ProductView {
  return window.localStorage.getItem(STORAGE_KEY) === 'list' ? 'list' : 'grid';
}

function subscribe(onChange: () => void) {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/**
 * Persists the user's preferred product listing layout (grid/list) across
 * category + search pages via localStorage. Multiple mounts (e.g. the
 * PlpToolbar's toggle button and the grid below it) stay in sync via a
 * custom event — no context provider needed for two sibling client islands.
 *
 * Uses useSyncExternalStore (not useState+useEffect) specifically to avoid a
 * grid→list flash for returning users: with useEffect, SSR always renders
 * 'grid', then a post-mount effect flips to the stored 'list' preference —
 * visible as a layout jump on every load. useSyncExternalStore resolves the
 * real value during the commit phase (via getServerSnapshot on the server,
 * then re-synced before paint on the client), which React's hydration
 * machinery is built to handle without that flash.
 */
export function useProductView() {
  const view = useSyncExternalStore(subscribe, readStored, () => 'grid' as ProductView);

  const setView = useCallback((next: ProductView) => {
    window.localStorage.setItem(STORAGE_KEY, next);
    window.dispatchEvent(new Event(CHANGE_EVENT));
  }, []);

  return { view, setView };
}
