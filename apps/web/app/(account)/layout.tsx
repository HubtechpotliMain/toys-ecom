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
        {/*
          Two independent layouts, not one layout with a hidden column.

          Below `lg` this is a single full-bleed column: no sidebar exists at
          all, the /account overview is the navigation hub, and the bottom nav
          is the only persistent chrome.

          At `lg` a fixed 232px rail appears beside a content column capped at
          820px — wide enough for an order with thumbnails, narrow enough that
          a two-column desktop page is never mostly empty.

          `min-w-0` on the content column is load-bearing, not decoration: a
          flex/grid child defaults to `min-width:auto`, so one unbreakable
          string (an order number, a SKU, an email) sets a min-content floor
          wider than the viewport and the whole *document* scrolls sideways —
          which is what pushed "Manage" off the right edge of the old mobile
          overview. Every variable-length string inside also truncates or
          wraps; the two together are the fix, not `overflow-x: hidden`.
        */}
        <div className="mx-auto w-full max-w-[1200px] px-4 pb-10 pt-5 sm:pt-7 lg:px-6">
          <div className="lg:flex lg:items-start lg:gap-10">
            <aside className="hidden lg:block lg:w-[232px] lg:shrink-0">
              <AccountSidebar />
            </aside>
            <div className="min-w-0 flex-1 lg:max-w-[820px]">{children}</div>
          </div>
        </div>
      </RequireAuth>
    </SiteChrome>
  );
}
