import dynamic from 'next/dynamic';
import { AnnouncementBarClient } from '@/components/layout/AnnouncementBarClient';
import { Header } from '@/components/layout/Header';
import { SkipLink } from '@/components/layout/SkipLink';
import { Footer } from '@/components/layout/Footer';
import { NotificationDrawer } from '@/components/notifications/NotificationDrawer';
import { CompareDrawer } from '@/components/compare/CompareDrawer';
import { SearchOverlayHost } from '@/components/search/overlay/SearchOverlayHost';
import { ScrollProgress } from '@repo/ui/patterns/scroll-progress';

const MiniCartDrawer = dynamic(
  () => import('@/components/cart/mini-cart/MiniCartDrawer').then((m) => m.MiniCartDrawer),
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
      <MiniCartDrawer />
      <NotificationDrawer />
      <CompareDrawer />
      <SearchOverlayHost />
    </>
  );
}
