'use client';

import dynamic from 'next/dynamic';
import { useSearchOverlay } from '@/stores/search-overlay-store';

const SearchOverlay = dynamic(
  () => import('@/components/search/overlay/SearchOverlay').then((m) => m.SearchOverlay),
  { ssr: false },
);

/** Lazy-loads search overlay chunk on first open */
export function SearchOverlayHost() {
  const isOpen = useSearchOverlay((s) => s.isOpen);
  if (!isOpen) return null;
  return <SearchOverlay />;
}
