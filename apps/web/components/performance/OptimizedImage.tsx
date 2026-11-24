import Image, { type ImageProps } from 'next/image';
import { IMAGE_BLUR_DATA_URL, isOptimizableImageHost, pickBlurHash } from '@/lib/image-utils';
import { mediaUrl } from '@/lib/media-url';

type OptimizedImageProps = ImageProps & {
  blurHash?: string | null;
  /** When true, disables lazy loading (use for LCP images only) */
  priority?: boolean;
};

/** Enterprise image wrapper — AVIF/WebP via next.config, blur placeholder, lazy by default */
export function OptimizedImage({
  blurHash,
  priority = false,
  loading,
  placeholder,
  blurDataURL,
  alt = '',
  src: rawSrc,
  className,
  ...props
}: OptimizedImageProps) {
  // r2.dev -> custom media domain when NEXT_PUBLIC_MEDIA_ORIGIN is set (see lib/media-url.ts).
  const src = typeof rawSrc === 'string' ? mediaUrl(rawSrc) : rawSrc;
  if (!src || (typeof src === 'string' && !src.trim())) {
    return (
      <div
        className={className}
        aria-hidden
        style={{ background: 'var(--surface-mist, #f3f4f6)', width: '100%', height: '100%' }}
      />
    );
  }

  const customBlur = pickBlurHash(blurHash);
  // A blur placeholder is only worth its bytes when it is a real preview of
  // the picture (a per-image blurhash / blurDataURL) or the caller asked for
  // one. The shared grey fallback used to be inlined into every lazy image on
  // the page — ~760 bytes of SVG each, ~90 KB on the homepage — for a box the
  // container background already paints.
  const useBlur = placeholder === 'blur' || Boolean(customBlur) || Boolean(blurDataURL);
  // Catalog/banner image URLs sometimes point at hosts outside next.config's
  // (deliberately narrow) remotePatterns allowlist — routing those through
  // /_next/image 400s instead of rendering. Fall back to an unoptimized
  // <img> (browser fetches it directly) so the image still displays.
  const canOptimize = typeof src === 'string' ? isOptimizableImageHost(src) : true;

  return (
    <Image
      {...props}
      src={src}
      className={className}
      alt={alt}
      priority={priority}
      loading={loading ?? (priority ? undefined : 'lazy')}
      placeholder={useBlur ? 'blur' : 'empty'}
      blurDataURL={blurDataURL ?? customBlur ?? IMAGE_BLUR_DATA_URL}
      unoptimized={props.unoptimized ?? !canOptimize}
    />
  );
}
