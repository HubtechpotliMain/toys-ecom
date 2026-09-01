import type { Metadata } from 'next';
import { SiteChrome } from '@/components/layout/SiteChrome';

/**
 * Private, per-customer pages. They are the ONE exception to the site-wide
 * `index,follow` in lib/seo-engine.ts: there is nothing here for a crawler to
 * rank, and the pages are meaningless (or empty) without the visitor's own
 * session. Kept out of the index deliberately.
 *
 * Child pages set only `title`, so this `robots` is inherited by all of them.
 */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function CheckoutLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome>
      <div className="container mx-auto px-4 py-6 sm:py-8">{children}</div>
    </SiteChrome>
  );
}
