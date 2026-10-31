import type { Metadata } from 'next';
import { buildContentMetadata } from '@/components/content/page-kit';

// Metadata lives here (kept from when the page was a client component).
// Confirmed live earlier: /faq carried the homepage title and no canonical.
export const metadata: Metadata = buildContentMetadata({
  title: 'FAQ – Orders, Delivery, Returns & Toy Safety',
  description:
    'Answers to common questions about ordering toys from Khilona Junction: delivery times across India, returns and refunds, payment options, and toy safety.',
  path: '/faq',
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
