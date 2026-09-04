import type { Metadata } from 'next';
import { giftFinderMeta } from '@/lib/seo-engine';

// The gift finder is a real, indexable destination ("gift finder for kids"),
// but the page is a client component — its metadata lives here.
export const metadata: Metadata = giftFinderMeta();

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
