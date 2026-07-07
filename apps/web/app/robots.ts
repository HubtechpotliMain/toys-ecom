import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/products', '/categories', '/brands', '/collections', '/explore', '/blog', '/search', '/about', '/faq', '/contact', '/terms', '/privacy', '/shipping-policy', '/refund'],
        disallow: ['/account', '/checkout', '/cart', '/login', '/register', '/forgot-password', '/reset-password', '/verify-email', '/api'],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
  };
}

