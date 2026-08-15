import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/products/',
          '/categories/',
          '/brands/',
          '/collections/',
          '/explore/',
          '/blog/',
          '/search',
          '/about',
          '/faq',
          '/contact',
          '/terms',
          '/privacy',
          '/shipping-policy',
          '/refund',
        ],
        disallow: [
          '/account',
          '/account/',
          '/checkout',
          '/checkout/',
          '/cart',
          '/login',
          '/register',
          '/forgot-password',
          '/reset-password',
          '/verify-email',
          '/api/',
          '/compare',
          '/wishlist',
          '/_next/',
          '/admin/',
          '/feed/',
        ],
      },
      {
        userAgent: 'Googlebot-Image',
        allow: ['/'],
        disallow: ['/api/'],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
