import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@repo/ui', '@repo/types'],
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: 'localhost' },
    ],
  },
  /**
   * Browser calls `/api/backend/*` (same origin).
   * Long-running requests are proxied by `app/api/backend/[...path]/route.ts` (120s).
   */
  async rewrites() {
    return [];
  },
};

export default nextConfig;
