import type { NextConfig } from 'next';

const apiUpstream = (
  process.env.API_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  'http://localhost:3001/v1'
).replace(/\/$/, '');

const nextConfig: NextConfig = {
  transpilePackages: ['@repo/ui', '@repo/types'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: 'localhost' },
    ],
  },
  /**
   * Browser calls `/api/backend/*` (same origin as the admin app).
   * Next proxies to the Railway API so CORS never blocks product dashboard / uploads.
   */
  async rewrites() {
    return [
      {
        source: '/api/backend/:path*',
        destination: `${apiUpstream}/:path*`,
      },
    ];
  },
};

export default nextConfig;
