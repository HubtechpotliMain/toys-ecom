import type { Metadata } from 'next';
import { AccountSidebar } from '@/components/account/AccountSidebar';
import { SiteChrome } from '@/components/layout/SiteChrome';
import { RequireAuth } from '@/components/auth/RequireAuth';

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

export default function AccountLayout({ children }: { children: React.ReactNode }) {
  return (
    <SiteChrome>
    <RequireAuth>
    <div className="container mx-auto px-4 py-6 sm:py-8">
      <div className="grid gap-8 lg:grid-cols-4">
        {/* Desktop keeps the persistent sidebar; on mobile the account
            overview acts as the navigation hub (grouped links) and sub-pages
            drill down with browser Back + the bottom-nav Account tab, which is
            the standard mobile commerce pattern and avoids a cramped
            horizontal-scroll nav bar on top of every page. */}
        <aside className="hidden lg:col-span-1 lg:block">
          <AccountSidebar />
        </aside>
        <div className="lg:col-span-3">{children}</div>
      </div>
    </div>
    </RequireAuth>
    </SiteChrome>
  );
}
