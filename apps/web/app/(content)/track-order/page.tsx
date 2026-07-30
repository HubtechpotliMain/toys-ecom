import type { Metadata } from 'next';
import { buildContentMetadata } from '@/components/content/page-kit';
import { TrackOrderClient } from './TrackOrderClient';

export const metadata: Metadata = buildContentMetadata({
  title: 'Track Order',
  description:
    'Track your Khilona Junction order in real time. Enter your order ID and phone or email to follow delivery status.',
  path: '/track-order',
});

export default function TrackOrderPage() {
  return <TrackOrderClient />;
}
