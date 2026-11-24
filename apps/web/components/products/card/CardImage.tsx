'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CardThumbnail } from '@repo/types';
import { cardImageSources } from '@/lib/card-image';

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

const FILL: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
};

/**
 * Product card image, served from renditions stored at upload time.
 *
 * It is a plain `<img>` with `srcset`, not `next/image`: the files already
 * exist at the right sizes, so nothing needs to be resized on request, and the
 * storefront has no dependency on an image-transformation allowance.
 *
 * If a rendition fails to load, the next source in the chain is tried, ending
 * with the original upload. Only when that fails too does the card fall back
 * to its placeholder.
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
  const chain = sources?.chain ?? [];
  const [step, setStep] = useState(0);
  const ref = useRef<HTMLImageElement>(null);

  // A different product reuses this component in a virtualised list.
  useEffect(() => setStep(0), [src, thumbnail?.small, thumbnail?.medium]);

  const advance = useCallback(() => {
    setStep((current) => {
      const next = current + 1;
      if (next >= chain.length) onUnavailable?.();
      return next;
    });
  }, [chain.length, onUnavailable]);

  // An image can finish loading, or fail, before React attaches its handlers
  // (server-rendered markup, a cached file). Catch both cases after mount and
  // after every source change.
  useEffect(() => {
    const img = ref.current;
    if (!img || !img.complete) return;
    if (img.naturalWidth > 0) onLoad?.();
    else if (img.currentSrc || img.src) advance();
  }, [step, advance, onLoad]);

  if (!sources || step >= chain.length) return null;

  // Only the first attempt offers the browser a choice of renditions. After a
  // failure the exact next URL is requested, so a broken rendition cannot be
  // picked again.
  const first = step === 0;

  return (
    // eslint-disable-next-line @next/next/no-img-element -- stored renditions are served directly; see the comment above.
    <img
      ref={ref}
      src={first ? sources.src : chain[step]}
      srcSet={first ? sources.srcSet : undefined}
      sizes={first && sources.srcSet ? sizes : undefined}
      alt={alt}
      className={className}
      style={FILL}
      loading={priority ? 'eager' : 'lazy'}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onLoad={onLoad}
      onError={advance}
    />
  );
}
