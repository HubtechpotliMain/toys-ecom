'use client';

import dynamic from 'next/dynamic';

const CompareDrawer = dynamic(
  () => import('@/components/compare/CompareDrawer').then((m) => m.CompareDrawer),
  { ssr: false },
);

export function LazyCompareDrawer() {
  return <CompareDrawer />;
}
