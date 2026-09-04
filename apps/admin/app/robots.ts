import type { MetadataRoute } from 'next';

// The admin panel is an authenticated tool, not a website. Nothing on it
// should be crawled or indexed (confirmed live: admin.khilonajunction.com
// answered crawlers with a 200 login page, no robots.txt and no noindex).
export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: '*', disallow: '/' }] };
}
