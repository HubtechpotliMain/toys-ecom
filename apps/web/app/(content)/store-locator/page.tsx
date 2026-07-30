import type { Metadata } from 'next';
import { buildContentMetadata } from '@/components/content/page-kit';
import { StoreLocatorClient } from './StoreLocatorClient';

export const metadata: Metadata = buildContentMetadata({
  title: 'Store Locator',
  description:
    'Find Khilona Junction stores near you — Bengaluru, Mumbai, Delhi, Hyderabad and more experience locations.',
  path: '/store-locator',
});

export default function StoreLocatorPage() {
  return <StoreLocatorClient />;
}
