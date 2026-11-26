import type { NextConfig } from 'next';
import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare';

// Gives `next dev` access to the Cloudflare bindings in wrangler.jsonc. It does
// nothing in production builds.
initOpenNextCloudflareForDev();
// Deployed alongside pnpm-lock.yaml sync (Sept 2026): Vercel skips lockfile-only commits as "not affected".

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
    // Serve images straight from storage instead of through /_next/image.
    //
    // On Cloudflare every distinct (image, width, quality) is one Images
    // transformation. On 24 Nov 2026 the optimiser began answering
    // 403 "Blocked" for every size it had not already cached, while sizes cached
    // earlier kept working and the originals on R2 answered 200: product photos
    // showed "This image could not be loaded" across the storefront. The
    // originals are already compressed (AVIF/WebP, tens of KB), so serving them
    // directly costs little and cannot fail this way. Set
    // NEXT_IMAGE_OPTIMIZATION=on at build time to turn the optimiser back on
    // once the Images allowance is confirmed.
    unoptimized: process.env.NEXT_IMAGE_OPTIMIZATION !== 'on',
    // WebP only: on Cloudflare every distinct (image, width, quality, format)
    // is a billable Images transformation, and AVIF doubled the count for a
    // small saving over WebP. Browsers without WebP get the original.
    formats: ['image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // R2 objects are keyed by upload timestamp and never rewritten in place,
    // so an optimized rendition can be held for a long time. With 3600s every
    // product image expired from the optimizer (and the CDN) hourly and was
    // re-fetched from R2 and re-encoded — confirmed live as X-Vercel-Cache:
    // MISS on product images with Cache-Control: max-age=3600. Upstream
    // Cache-Control, when present, still wins if it is longer.
    minimumCacheTTL: 60 * 60 * 24 * 31,
    // 75 is the default; 90 is the only explicit quality used (hero banner).
    qualities: [75, 90],
    remotePatterns,
  },
  // Metadata (title, canonical, robots) is streamed for ordinary browsers in
  // Next 15.2+, which also means a notFound() thrown from generateMetadata
  // lands AFTER a 200 shell has been flushed — a soft 404 (confirmed live for
  // unknown product/category/brand slugs). For crawlers listed here Next
  // blocks on metadata instead, so they receive the real status code and the
  // full <head> in the initial HTML. Google's own crawlers are added to the
  // default list, which only covers preview bots and Bing.
  htmlLimitedBots:
    /Googlebot|Google-InspectionTool|Storebot-Google|AdsBot-Google|Googlebot-Image|GoogleOther|Mediapartners-Google|bingbot|BingPreview|Slurp|DuckDuckBot|Baiduspider|YandexBot|Applebot|facebookexternalhit|Twitterbot|LinkedInBot|WhatsApp|Slackbot|Discordbot|TelegramBot|PetalBot|Chrome-Lighthouse|SemrushBot|AhrefsBot|Screaming Frog/i,
  experimental: {
    // Do not include framer-motion — optimizePackageImports breaks `motion.*`
    // (renders as undefined → prerender "Element type is invalid").
    // Do not also use modularizeImports for lucide-react — it conflicts with this
    // and can leave icons undefined at prerender time.
    optimizePackageImports: ['lucide-react', '@tanstack/react-query'],
    // Client router cache. Next 15 keeps dynamically rendered pages (category
    // listings with search params, account pages) for 0s, so every back/
    // forward and every repeat click re-fetched the RSC payload from the
    // server. 30s covers the "product → back to the list → next product"
    // loop without letting a stale cart or order page linger.
    staleTimes: { dynamic: 30, static: 300 },
  },
  async headers() {
    return [
      {
        // Baseline browser hardening. The API already sends the equivalent set;
        // the storefront sent only HSTS (added by Vercel). No CSP here yet: GTM
        // loads third-party tags dynamically and a wrong policy would blank
        // analytics or checkout, so that needs a report-only rollout first.
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // Geolocation stays available to this origin for the delivery
          // location prefill; everything else is off.
          // microphone=(self): voice search hands the microphone to the browser's own speech
          // recognition, on our pages only. No third-party frame may use it. (Owner decision D5.)
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(self), payment=(self)' },
          { key: 'X-DNS-Prefetch-Control', value: 'on' },
        ],
      },
      {
        // iOS Universal Links: Apple's CDN fetches this extension-less file
        // and requires application/json. Android's assetlinks.json already
        // gets the right type from its extension. Short cache so a signing
        // fingerprint or team id change propagates within the hour.
        source: '/.well-known/apple-app-site-association',
        headers: [
          { key: 'Content-Type', value: 'application/json' },
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
      {
        source: '/.well-known/assetlinks.json',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=3600' }],
      },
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
      { source: '/terms', destination: '/policies/terms-and-conditions', permanent: true },
      // The policy is published under "terms-and-conditions"; the old target
      // was a redirect straight into a 404 (confirmed live, Sept 2026).
      { source: '/policies/terms-of-service', destination: '/policies/terms-and-conditions', permanent: true },
      // The About page is published as the CMS page "about" and also mounted at
      // /about; one URL, one canonical (confirmed live: duplicate titles).
      { source: '/pages/about', destination: '/about', permanent: true },
      // Subcategories moved from a query parameter to a path segment. Next
      // cannot express "has this query key" redirects statically, so the
      // category page itself issues the 301 after validating the slug.
      { source: '/refund', destination: '/policies/refund-policy', permanent: true },
      { source: '/shipping-policy', destination: '/policies/shipping-policy', permanent: true },
      { source: '/cancellation', destination: '/policies/cancellation-policy', permanent: true },
    ];
  },
};

export default nextConfig;
