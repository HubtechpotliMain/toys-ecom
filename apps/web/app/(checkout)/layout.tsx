import type { Metadata } from 'next';
import { SiteChrome } from '@/components/layout/SiteChrome';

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
