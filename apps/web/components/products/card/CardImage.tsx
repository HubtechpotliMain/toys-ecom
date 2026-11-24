'use client';

import { useMemo } from 'react';
import type { CardThumbnail } from '@repo/types';
import { cardImageSources } from '@/lib/card-image';
import { RenditionImage } from '@/components/performance/RenditionImage';

interface CardImageProps {
  /** The original upload. Always the last thing tried. */
  src: string;
  /** Stored 320px / 640px renditions from the API, when the image has them. */
  thumbnail?: CardThumbnail | null;
  alt: string;
  sizes: string;
  className?: string;
  /** Above-the-fold cards: load eagerly and at high priority. */
  priority?: boolean;
  onLoad?: () => void;
  /** Called when every source, including the original, has failed. */
  onUnavailable?: () => void;
}

/**
 * Product card image, served from renditions stored at upload time
 * (see RenditionImage for the fallback chain and why this is not next/image).
 */
export function CardImage({
  src,
  thumbnail,
  alt,
  sizes,
  className,
  priority = false,
  onLoad,
  onUnavailable,
}: CardImageProps) {
  const sources = useMemo(() => cardImageSources(src, thumbnail), [src, thumbnail]);
  return (
    <RenditionImage
      sources={sources}
      alt={alt}
      sizes={sizes}
      className={className}
      priority={priority}
      onLoad={onLoad}
      onUnavailable={onUnavailable}
    />
  );
}
