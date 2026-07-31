import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@repo/ui', '@repo/types'],
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 3600,
    qualities: [75, 100],
    remotePatterns: [
      { protocol: 'https', hostname: '**' },
      { protocol: 'http', hostname: 'localhost' },
    ],
  },
  experimental: {
    // Do not include framer-motion — optimizePackageImports breaks `motion.*`
    // (renders as undefined → prerender "Element type is invalid").
    // Do not also use modularizeImports for lucide-react — it conflicts with this
    // and can leave icons undefined at prerender time.
    optimizePackageImports: ['lucide-react', '@tanstack/react-query'],
  },
  async headers() {
    return [
      {
        source: '/(.*\\.(?:avif|webp|png|jpg|jpeg|gif|svg|ico|woff2))',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=31536000, immutable' },
        ],
      },
    ];
  },
  async redirects() {
    return [
      {
        source: '/category/:slug',
        destination: '/categories/:slug',
        permanent: true,
      },
      {
        // PDP used to link here; explore only supports age|interest|occasion|budget|trending
        source: '/explore/categories/:slug',
        destination: '/categories/:slug',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
