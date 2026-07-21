import Image, { type ImageProps } from 'next/image';
import { IMAGE_BLUR_DATA_URL, pickBlurHash } from '@/lib/image-utils';

type OptimizedImageProps = Omit<ImageProps, 'placeholder' | 'blurDataURL'> & {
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
  ...props
}: OptimizedImageProps) {
  const customBlur = pickBlurHash(blurHash);
  const useBlur = placeholder === 'blur' || customBlur || blurDataURL || !priority;

  return (
    <Image
      {...props}
      priority={priority}
      loading={loading ?? (priority ? undefined : 'lazy')}
      placeholder={useBlur ? 'blur' : 'empty'}
      blurDataURL={blurDataURL ?? customBlur ?? IMAGE_BLUR_DATA_URL}
    />
  );
}
