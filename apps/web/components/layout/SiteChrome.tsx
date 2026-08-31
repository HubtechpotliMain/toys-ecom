import { headers } from 'next/headers';
import { AnnouncementBarClient } from '@/components/layout/AnnouncementBarClient';
import { Header } from '@/components/layout/Header';
import { SkipLink } from '@/components/layout/SkipLink';
import { Footer } from '@/components/layout/Footer';
import { SearchOverlayHost } from '@/components/search/overlay/SearchOverlayHost';
import { LazyMiniCartDrawer } from '@/components/cart/LazyMiniCartDrawer';
import { LazyCompareDrawer } from '@/components/compare/LazyCompareDrawer';
import { LazyNotificationDrawer } from '@/components/notifications/LazyNotificationDrawer';
import { ScrollProgress } from '@repo/ui/patterns/scroll-progress';
import { SiteChromeProvider } from '@/components/layout/footer/SiteChromeContext';
import { fetchSiteChrome } from '@/lib/site-chrome';
import { MobileBottomNav } from '@/components/layout/MobileBottomNav';
import { MobileDiscoveryGrid } from '@/components/layout/mobile-discovery/MobileDiscoveryGrid';
import { ServerDiscoveryNav } from '@/components/layout/ServerDiscoveryNav';

export async function SiteChrome({ children }: { children: React.ReactNode }) {
  const chrome = await fetchSiteChrome();
  // The full yellow discovery block (desktop "ALL CATEGORIES" bar + mobile
  // category/age/price/brand tile grid) is a discovery aid that belongs on
  // the homepage — repeating it above every category/product/cart/account
  // page (SiteChrome wraps all of them) read as a wall of yellow rather than
  // navigation. `x-pathname` is set by middleware.ts, the only place a
  // Server Component can read the current path from.
  const pathname = (await headers()).get('x-pathname');
  const isHomepage = pathname === '/';

  return (
    <SiteChromeProvider value={chrome}>
      <SkipLink />
      <ScrollProgress />
      <div className="flex min-h-screen flex-col">
        <AnnouncementBarClient />
        <Header discoveryNav={isHomepage ? <ServerDiscoveryNav /> : null} />
        {/* Mobile-only discovery grid — homepage only, see comment above */}
        {isHomepage ? <MobileDiscoveryGrid /> : null}
        <main id="main-content" className="flex-1" tabIndex={-1}>
          {children}
        </main>
        <Footer />
        <div className="h-14 lg:hidden" aria-hidden="true" />
      </div>
      <LazyMiniCartDrawer />
      <LazyNotificationDrawer />
      <LazyCompareDrawer />
      <SearchOverlayHost />
      <MobileBottomNav />
    </SiteChromeProvider>
  );
}
