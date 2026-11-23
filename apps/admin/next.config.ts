import type { NextConfig } from 'next';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

// Gives `next dev` access to the Cloudflare bindings in wrangler.jsonc. It does
// nothing in production builds.
initOpenNextCloudflareForDev();
// Deployed alongside pnpm-lock.yaml sync (Sept 2026): Vercel skips lockfile-only commits as "not affected".

// See apps/web/next.config.ts for the full rationale — a wildcard hostname
// here turns /_next/image into an open image proxy, reachable by any
// unauthenticated visitor, and a live vector for the libvips CVEs sharp
// <0.35.0 inherits (this workspace's Next-internal sharp is still on
// 0.34.5; see PRODUCTION_AUDIT_PROGRESS.md).
const r2Hostname = (() => {
  try {
    return process.env.R2_PUBLIC_URL ? new URL(process.env.R2_PUBLIC_URL).hostname : undefined;
  } catch {
    return undefined;
  }
})();

const remotePatterns: NonNullable<NextConfig['images']>['remotePatterns'] = [
  ...(r2Hostname ? [{ protocol: 'https' as const, hostname: r2Hostname }] : []),
  { protocol: 'https', hostname: '*.r2.dev' },
  { protocol: 'https', hostname: '*.r2.cloudflarestorage.com' },
  { protocol: 'http', hostname: 'localhost' },
];

const nextConfig: NextConfig = {
  transpilePackages: ['@repo/ui', '@repo/types'],
  images: {
    remotePatterns,
    // Same rationale as apps/web/next.config.ts: upload keys are immutable.
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },
  /**
   * Browser calls `/api/backend/*` (same origin).
   * Long-running requests are proxied by `app/api/backend/[...path]/route.ts` (120s).
   */
  async rewrites() {
    return [];
  },
  /**
   * The admin never needs to be framed and never needs device APIs. These were
   * absent in production (only HSTS was sent). The API sends its own set.
   */
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        ],
      },
    ];
  },
};

export default nextConfig;
