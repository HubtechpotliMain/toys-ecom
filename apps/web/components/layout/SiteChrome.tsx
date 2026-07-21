import dynamic from 'next/dynamic';
import { AnnouncementBarClient } from '@/components/layout/AnnouncementBarClient';
import { Header } from '@/components/layout/Header';
import { SkipLink } from '@/components/layout/SkipLink';
import { Footer } from '@/components/layout/Footer';
import { SearchOverlayHost } from '@/components/search/overlay/SearchOverlayHost';
import { LazyMiniCartDrawer } from '@/components/cart/LazyMiniCartDrawer';
import { ScrollProgress } from '@repo/ui/patterns/scroll-progress';

const CompareDrawer = dynamic(
  () => import('@/components/compare/CompareDrawer').then((m) => m.CompareDrawer),
  { ssr: false },
);
const NotificationDrawer = dynamic(
  () => import('@/components/notifications/NotificationDrawer').then((m) => m.NotificationDrawer),
  { ssr: false },
);

export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <SkipLink />
      <ScrollProgress />
      <div className="flex min-h-screen flex-col">
        <AnnouncementBarClient />
        <Header />
        <main id="main-content" className="flex-1" tabIndex={-1}>
          {children}
        </main>
        <Footer />
      </div>
      <LazyMiniCartDrawer />
      <NotificationDrawer />
      <CompareDrawer />
      <SearchOverlayHost />
    </>
  );
}
