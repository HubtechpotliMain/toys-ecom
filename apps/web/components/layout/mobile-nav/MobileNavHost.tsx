'use client';

import dynamic from 'next/dynamic';

const MobileNavigation = dynamic(
  () => import('@/components/layout/mobile-nav/MobileNavigation').then((m) => m.MobileNavigation),
  { ssr: false },
);

interface MobileNavHostProps {
  open: boolean;
  onClose: () => void;
}

/** Lazy-loads station directory chunk on first menu open */
export function MobileNavHost({ open, onClose }: MobileNavHostProps) {
  if (!open) return null;
  return <MobileNavigation open={open} onClose={onClose} />;
}
