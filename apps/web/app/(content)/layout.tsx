import { SiteChrome } from '@/components/layout/SiteChrome';

/** Full-bleed heroes live on content pages; CMS pages add their own container in CmsPageContent. */
export default function ContentLayout({ children }: { children: React.ReactNode }) {
  return <SiteChrome>{children}</SiteChrome>;
}
