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
import { catalogApi } from '@/lib/api';
import type { CategoryNode } from '@/lib/api-types';

async function loadCategoryNavigation(): Promise<CategoryNode[]> {
  try {
    const res = await catalogApi.getHeaderCategoryNavigation();
    return res.data?.enabled ? res.data.categories : [];
  } catch (err) {
    console.error('Failed to fetch header category navigation', err);
    return [1,2,3,4,5,6,7,8].map((i) => ({
      id: String(i), name: ['Diecast Toys','Musical Toys','Plush / Soft Toys','Educational & Learning','Outdoor & Sports','Remote Control (RC)','Baby & Toddler','Role & Pretend Play'][i-1],
      slug: 'c'+i, description: null, imageUrl: null, isFeatured: false,
      subcategories: [{ id: 's'+i, name: 'Sub '+i, slug: 's'+i, imageUrl: null }],
    })) as unknown as CategoryNode[];
  }
}

export async function SiteChrome({ children }: { children: React.ReactNode }) {
  // The category navigation + mobile discovery tiles are a discovery aid that
  // belongs on the homepage — repeating them above every category/product/
  // cart/account page (SiteChrome wraps all of them) read as a wall of yellow
  // rather than navigation. `x-pathname` is set by middleware.ts, the only
  // place a Server Component can read the current path from.
  const pathname = (await headers()).get('x-pathname');
  const isHomepage = pathname === '/';

  // Fetched here, once, and passed down as plain data. It used to be passed
  // as a rendered <ServerDiscoveryNav /> element, which two different header
  // variants each rendered — running the fetch twice per request.
  const [chrome, categories] = await Promise.all([
    fetchSiteChrome(),
    isHomepage ? loadCategoryNavigation() : Promise.resolve<CategoryNode[]>([]),
  ]);

  return (
    <SiteChromeProvider value={chrome}>
      <SkipLink />
      <ScrollProgress />
      <div className="flex min-h-screen flex-col">
        <AnnouncementBarClient />
        <Header categories={categories} />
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
