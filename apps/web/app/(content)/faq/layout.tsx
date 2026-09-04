import type { Metadata } from 'next';
import { buildContentMetadata } from '@/components/content/page-kit';

// The FAQ page is a client component (accordion state), so its metadata lives
// here. Confirmed live: /faq carried the homepage title and no canonical.
export const metadata: Metadata = buildContentMetadata({
  title: 'FAQ – Orders, Delivery, Returns & Toy Safety',
  description:
    'Answers to common questions about ordering toys from Khilona Junction: delivery times across India, returns and refunds, payment options, and toy safety.',
  path: '/faq',
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
