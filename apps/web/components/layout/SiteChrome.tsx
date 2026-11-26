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
import { BottomChromeSpacer } from '@/components/layout/BottomChromeSpacer';
import { catalogApi, cmsApi } from '@/lib/api';
import { DeliveryPolicyProvider } from '@/components/products/card/DeliveryPolicyContext';
import { parseFreeDeliveryThreshold } from '@/lib/delivery-policy';
import { RolloutFlagsProvider } from '@/components/flags/RolloutFlags';
import { FLAGS_OFF, readFlagValues, type StorefrontFlagValues } from '@/lib/flags';
import type { CategoryNode } from '@/lib/api-types';
import type { AnnouncementItem } from '@repo/types';

/**
 * Fetched here (60s revalidate, shared by every visitor) and handed to the
 * client bar as initial data. It used to be fetched only in the browser, one
 * cross-region proxy call on every page view for a list that changes when an
 * admin edits it.
 */
async function loadAnnouncements(): Promise<AnnouncementItem[] | null> {
  try {
    const res = await cmsApi.getAnnouncementBar();
    return Array.isArray(res.data) && res.data.length > 0 ? res.data : null;
  } catch {
    return null;
  }
}

/**
 * Public store settings, read once per render: the free-delivery threshold
 * for product-card claims (null when unreadable) and the rollout flags
 * (everything off when unreadable: a failed read must never switch a feature on).
 */
async function loadPublicSettings(): Promise<{ freeDeliveryThreshold: number | null; flags: StorefrontFlagValues }> {
  try {
    const res = await cmsApi.getPublicSettings();
    return {
      freeDeliveryThreshold: parseFreeDeliveryThreshold(res.data?.free_shipping_threshold),
      flags: readFlagValues(res.data),
    };
  } catch {
    return { freeDeliveryThreshold: null, flags: FLAGS_OFF };
  }
}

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
  // Deliberately does NOT read headers() to detect the homepage.
  //
  // This component wraps (shop), (checkout), (account) and (content) — every
  // user-facing page — and reading headers() in a layout opts the entire route
  // tree into dynamic rendering. The build output confirmed the cost:
  // prerender-manifest.json listed `dynamicRoutes: []` and only five static
  // entries, the sole real page among them being the one page outside these
  // route groups. Every `export const revalidate` in the app was therefore
  // dead code, and every homepage, category and product request paid a full
  // Vercel-to-Railway render.
  //
  // The homepage-only chrome is gated client-side instead, where it already
  // was: Header derives isHomepage from usePathname() (and its own comment
  // calls that the authoritative source, because a shared layout can be
  // preserved across client navigations while x-pathname goes stale).
  // Removing the server-side gate loses nothing it was not already enforcing.
  //
  // Category navigation is now always fetched. It is a 60s-cached call, and
  // paying it on non-homepage routes is far cheaper than making every route in
  // the application dynamic to avoid it.
  const [chrome, categories, announcements, settings] = await Promise.all([
    fetchSiteChrome(),
    loadCategoryNavigation(),
    loadAnnouncements(),
    loadPublicSettings(),
  ]);

  return (
    <SiteChromeProvider value={chrome}>
      <RolloutFlagsProvider values={settings.flags}>
      <DeliveryPolicyProvider freeDeliveryThreshold={settings.freeDeliveryThreshold}>
        <SkipLink />
        <ScrollProgress />
        <div className="flex min-h-screen flex-col">
          <AnnouncementBarClient initialItems={announcements} />
          <Header categories={categories} />
          <main id="main-content" className="flex-1 outline-none" tabIndex={-1}>
            {children}
          </main>
          <Footer />
          <BottomChromeSpacer />
        </div>
        <LazyMiniCartDrawer />
        <LazyNotificationDrawer />
        <LazyCompareDrawer />
        <SearchOverlayHost />
        <MobileBottomNav />
      </DeliveryPolicyProvider>
      </RolloutFlagsProvider>
    </SiteChromeProvider>
  );
}
