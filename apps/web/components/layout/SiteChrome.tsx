import { AnnouncementBarClient } from '@/components/layout/AnnouncementBarClient';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { CartDrawer } from '@/components/cart/CartDrawer';
import { NotificationDrawer } from '@/components/notifications/NotificationDrawer';
import { CompareDrawer } from '@/components/compare/CompareDrawer';
import { ScrollProgress } from '@repo/ui/patterns/scroll-progress';

export function SiteChrome({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ScrollProgress />
      <div className="flex min-h-screen flex-col">
        <AnnouncementBarClient />
        <Header />
        <main className="flex-1">{children}</main>
        <Footer />
      </div>
      <CartDrawer />
      <NotificationDrawer />
      <CompareDrawer />
    </>
  );
}
