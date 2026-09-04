import type { NextConfig } from 'next';

// Next's Image Optimization API fetches and decodes (via sharp/libvips)
// whatever URL matches `remotePatterns` — a wildcard hostname turns
// `/_next/image?url=<anything>` into an open image proxy: any HTTPS URL,
// attacker-controlled included, gets fetched server-side and run through
// sharp. That's a real, unauthenticated, internet-reachable exposure (SSRF-
// adjacent, and a concrete vector for CVE-2026-33327/33328/35590/35591 —
// libvips crafted-image DoS/memory-corruption bugs fixed in sharp >=0.35.0
// — while this workspace still resolves an older sharp for Next's own
// internal use; see PRODUCTION_AUDIT_PROGRESS.md). Scope this to the actual
// image hosts the storefront serves from instead.
const r2Hostname = (() => {
  try {
    return process.env.R2_PUBLIC_URL ? new URL(process.env.R2_PUBLIC_URL).hostname : undefined;
  } catch {
    return undefined;
  }
})();

const remotePatterns: NonNullable<NextConfig['images']>['remotePatterns'] = [
  ...(r2Hostname ? [{ protocol: 'https' as const, hostname: r2Hostname }] : []),
  // R2's default public hostnames — used when R2_PUBLIC_URL isn't
  // configured (see media-storage.service.ts's buildPublicUrl fallback).
  { protocol: 'https', hostname: '*.r2.dev' },
  { protocol: 'https', hostname: '*.r2.cloudflarestorage.com' },
  { protocol: 'http', hostname: 'localhost' },
  // Seed/demo placeholder images only — never used for real product data,
  // and only wired in outside production so this can't widen the
  // production attack surface.
  ...(process.env.NODE_ENV !== 'production' ? [{ protocol: 'https' as const, hostname: 'placehold.co' }] : []),
];

const nextConfig: NextConfig = {
  // Lets a production build target its own output directory. Without this, a
  // `next build` run while a dev server is live on the same checkout share
  // `.next`, and the dev server's writes corrupt the build's manifests
  // mid-collection ("Cannot find module for page: /_document").
  distDir: process.env.NEXT_DIST_DIR ?? '.next',
  transpilePackages: ['@repo/ui', '@repo/types'],
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  // Inject the R2 hostname into the client bundle (regardless of prefix)
  // so lib/image-utils.ts's isOptimizableImageHost() can mirror the exact
  // same allowlist as `images.remotePatterns` below, client-side — without
  // this, a custom (non-*.r2.dev) R2_PUBLIC_URL would make every real
  // product image look "unoptimizable" to that client-side check.
  env: {
    NEXT_PUBLIC_R2_HOSTNAME: r2Hostname ?? '',
  },
  images: {
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    minimumCacheTTL: 3600,
    qualities: [75, 100],
    remotePatterns,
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
        source: '/explore/categories/:slug',
        destination: '/categories/:slug',
        permanent: true,
      },
      { source: '/privacy', destination: '/policies/privacy-policy', permanent: true },
      { source: '/terms', destination: '/policies/terms-of-service', permanent: true },
      { source: '/refund', destination: '/policies/refund-policy', permanent: true },
      { source: '/shipping-policy', destination: '/policies/shipping-policy', permanent: true },
      { source: '/cancellation', destination: '/policies/cancellation-policy', permanent: true },
    ];
  },
};

export default nextConfig;
