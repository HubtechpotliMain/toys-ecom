/** 1x1 neutral gray JPEG — lightweight blur placeholder for next/image */
export const IMAGE_BLUR_DATA_URL =
  'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/2wBDAQkJCQwLDBgNDRgyIRwhMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjIyMjL/wAARCAABAAEDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFQEBAQAAAAAAAAAAAAAAAAAAAAX/xAAUEQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIRAxEAPwCwAA8A/9k=';

export const IMAGE_SIZE_PRESETS = {
  productCard: '(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw',
  productGallery: '(max-width: 1024px) 100vw, 50vw',
  productThumb: '80px',
  hero: '100vw',
  category: '(max-width: 768px) 50vw, 25vw',
  brand: '120px',
  avatar: '48px',
} as const;

export function pickBlurHash(blurHash?: string | null): string | undefined {
  if (!blurHash?.startsWith('data:')) return undefined;
  return blurHash;
}

/**
 * next.config.ts's `images.remotePatterns` is intentionally scoped to just
 * R2/localhost (a wildcard `hostname: '**'` is an open image-proxy/SSRF
 * risk — see the comment there). Real catalog/banner data can still contain
 * image URLs on other hosts (stock-photo sites, scraped thumbnails, etc.
 * entered as a raw URL rather than uploaded to R2) — Next's image optimizer
 * (`/_next/image`) 400s on any host not in that allowlist, breaking the
 * <img> entirely rather than just skipping optimization for it. Mirror the
 * same allowlist here (client-safe: no server env access) so callers can
 * pass `unoptimized` for anything that would otherwise 400 — the browser
 * then fetches the URL directly (no optimization, but it displays).
 */
export function isOptimizableImageHost(src: string): boolean {
  if (!src.startsWith('http://') && !src.startsWith('https://')) return true; // local/relative asset
  try {
    const { hostname, protocol } = new URL(src);
    if (protocol === 'http:' && hostname === 'localhost') return true;
    if (protocol !== 'https:') return false;
    if (hostname.endsWith('.r2.dev') || hostname.endsWith('.r2.cloudflarestorage.com')) return true;
    if (typeof window !== 'undefined' && hostname === window.location.hostname) return true;
    const r2Hostname = process.env.NEXT_PUBLIC_R2_HOSTNAME;
    if (r2Hostname && hostname === r2Hostname) return true;
    return false;
  } catch {
    return false;
  }
}
