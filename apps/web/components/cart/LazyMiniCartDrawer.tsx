'use client';

import dynamic from 'next/dynamic';

const MiniCartDrawer = dynamic(
  () => import('@/components/cart/mini-cart/MiniCartDrawer').then((m) => m.MiniCartDrawer),
  { ssr: false },
);

export function LazyMiniCartDrawer() {
  return <MiniCartDrawer />;
}
