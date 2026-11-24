'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { CardImageSources } from '@/lib/card-image';

export interface RenditionImageProps {
  /** From `cardImageSources` / `renditionSources`: srcset plus a fallback chain. */
  sources: CardImageSources | null;
  alt: string;
  sizes: string;
  className?: string;
  /** LCP image: eager + fetchpriority=high. */
  priority?: boolean;
  /** Non-priority images: lazy by default; `eager` for an adjacent carousel slide. */
  loading?: 'eager' | 'lazy';
  /** Absolutely fill the positioned parent (the `fill` of next/image). Default true. */
  fill?: boolean;
  style?: React.CSSProperties;
  onLoad?: () => void;
  /** Called when every source, the original included, has failed. */
  onUnavailable?: () => void;
}

const FILL: React.CSSProperties = {
  position: 'absolute',
  inset: 0,
  width: '100%',
  height: '100%',
};

/**
 * A plain `<img>` over renditions stored at upload time.
 *
 * Not `next/image`: the files already exist at the right sizes, so nothing is
 * resized on request and the storefront does not depend on an image
 * transformation allowance (Cloudflare Images, error 9422 / 403 when spent).
 *
 * If a source fails, the next one in `sources.chain` is requested, ending with
 * the original upload; only when that fails too is `onUnavailable` called, so
 * one missing rendition can never show a broken image.
 */
export function RenditionImage({
  sources,
  alt,
  sizes,
  className,
  priority = false,
  loading,
  fill = true,
  style,
  onLoad,
  onUnavailable,
}: RenditionImageProps) {
  const chain = sources?.chain ?? [];
  const [step, setStep] = useState(0);
  const ref = useRef<HTMLImageElement>(null);
  const key = chain.join('|');

  // A different image reuses this component (virtualised list, gallery).
  useEffect(() => setStep(0), [key]);

  const advance = useCallback(() => {
    setStep((current) => {
      const next = current + 1;
      if (next >= chain.length) onUnavailable?.();
      return next;
    });
  }, [chain.length, onUnavailable]);

  // An image can finish loading, or fail, before React attaches its handlers
  // (server-rendered markup, a cached file). Catch both after mount and after
  // every source change.
  useEffect(() => {
    const img = ref.current;
    if (!img || !img.complete) return;
    if (img.naturalWidth > 0) onLoad?.();
    else if (img.currentSrc || img.src) advance();
  }, [step, advance, onLoad]);

  if (!sources || step >= chain.length) return null;

  // Only the first attempt offers the browser a choice; after a failure the
  // exact next URL is requested so a broken rendition cannot be picked again.
  const first = step === 0;

  return (
    // eslint-disable-next-line @next/next/no-img-element -- stored renditions are served directly; see above.
    <img
      ref={ref}
      src={first ? sources.src : chain[step]}
      srcSet={first ? sources.srcSet : undefined}
      sizes={first && sources.srcSet ? sizes : undefined}
      alt={alt}
      className={className}
      style={fill ? { ...FILL, ...style } : style}
      loading={priority ? 'eager' : (loading ?? 'lazy')}
      fetchPriority={priority ? 'high' : 'auto'}
      decoding="async"
      onLoad={onLoad}
      onError={advance}
    />
  );
}
