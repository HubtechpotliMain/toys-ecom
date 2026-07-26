import Image, { type ImageProps } from 'next/image';
import { IMAGE_BLUR_DATA_URL, pickBlurHash } from '@/lib/image-utils';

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
  src,
  className,
  ...props
}: OptimizedImageProps) {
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
  const useBlur = placeholder === 'blur' || customBlur || blurDataURL || !priority;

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
    />
  );
}
