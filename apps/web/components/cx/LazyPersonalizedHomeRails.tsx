'use client';

import dynamic from 'next/dynamic';

const PersonalizedHomeRails = dynamic(
  () => import('@/components/cx/PersonalizedHomeRails').then((m) => m.PersonalizedHomeRails),
  { ssr: false },
);

export function LazyPersonalizedHomeRails() {
  return <PersonalizedHomeRails />;
}
