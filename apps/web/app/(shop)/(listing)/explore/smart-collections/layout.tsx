import type { Metadata } from 'next';
import { utilityMeta } from '@/lib/seo-engine';

// Personalised collections — per-visitor page, never a search result. The page itself is a
// client component and cannot export metadata, so the noindex lives here.
export const metadata: Metadata = utilityMeta('Smart Collections');

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
