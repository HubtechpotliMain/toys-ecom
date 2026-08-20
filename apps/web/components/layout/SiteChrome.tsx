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

  return (
    <SiteChromeProvider value={chrome}>
      <SkipLink />
      <ScrollProgress />
      <div className="flex min-h-screen flex-col">
        <AnnouncementBarClient />
        <Header discoveryNav={<ServerDiscoveryNav />} />
        {/* Mobile-only discovery grid — sits below sticky header, scrolls with page */}
        <MobileDiscoveryGrid />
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
