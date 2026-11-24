import Image, { type ImageProps } from 'next/image';
import type { ImageVariantMap } from '@repo/types';
import { isOptimizableImageHost } from '@/lib/image-utils';
import { mediaUrl } from '@/lib/media-url';
import { renditionSources } from '@/lib/rendition-sources';
import { RenditionImage } from './RenditionImage';

type StoredImageProps = Omit<ImageProps, 'src' | 'fill'> & {
  src: string;
  /** Renditions the API attached (`…Variants`); absent → behaves like next/image. */
  variants?: ImageVariantMap | null;
  sizes: string;
};

/**
 * A `fill` image that prefers the renditions stored at upload.
 *
 * Category tiles, age groups and campaign posters store only the original
 * upload URL; some originals are 2048px RGBA PNGs of ~2.5 MB shown in a
 * ~120px circle. When the API attaches renditions this renders them through
 * RenditionImage (srcset + fallback to the original). Without renditions it
 * is exactly the next/image it replaces.
 */
export function StoredImage({ src, variants, alt, sizes, className, priority, loading, ...rest }: StoredImageProps) {
  const sources = variants ? renditionSources(src, variants, 'detail') : null;
  const hasRenditions = Boolean(sources && sources.chain.length > 1);
  if (sources && hasRenditions) {
    return (
      <RenditionImage
        sources={sources}
        alt={alt}
        sizes={sizes}
        className={className}
        priority={Boolean(priority)}
        loading={loading === 'eager' ? 'eager' : 'lazy'}
        style={rest.style}
      />
    );
  }
  const url = mediaUrl(src);
  return (
    <Image
      {...rest}
      src={url}
      alt={alt}
      fill
      sizes={sizes}
      className={className}
      {...(priority ? { priority: true } : { loading: loading ?? 'lazy' })}
      unoptimized={rest.unoptimized ?? !isOptimizableImageHost(url)}
    />
  );
}
