import type { Metadata } from 'next';
import { Suspense } from 'react';
import { buildContentMetadata } from '@/components/content/page-kit';
import { LoadingRows } from '@/components/common/LoadingRows';
import { TrackOrderClient } from './TrackOrderClient';

export const metadata: Metadata = buildContentMetadata({
  title: 'Track Order',
  description:
    'Track your Khilona Junction order in real time. Enter your order number to follow delivery status.',
  path: '/track-order',
});

export default function TrackOrderPage() {
  // TrackOrderClient reads `?order=` via useSearchParams (to auto-resume a
  // search after a logged-out visitor is sent to /login and back) — the App
  // Router requires that hook's consumer be wrapped in Suspense.
  return (
    <Suspense fallback={<LoadingRows rows={3} />}>
      <TrackOrderClient />
    </Suspense>
  );
}
