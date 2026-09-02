'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Expand, Play } from 'lucide-react';
import { Dialog, DialogContent } from '@repo/ui/dialog';
import { usePrefersReducedMotion } from '@repo/ui/motion';
import type { ProductImageDetail, ProductVideo } from '@repo/types';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface ProductGalleryProps {
  name: string;
  images: ProductImageDetail[];
  videos?: ProductVideo[];
  discount?: number | null;
}

export function ProductGallery({ name, images, videos = [], discount }: ProductGalleryProps) {
  const reducedMotion = usePrefersReducedMotion();
  const slides = [
    ...images.map((img) => ({ type: 'image' as const, ...img })),
    ...videos.map((v) => ({ type: 'video' as const, id: v.id, url: v.url, thumbnailUrl: v.thumbnailUrl, alt: v.title ?? name })),
  ];
  const [active, setActive] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [zooming, setZooming] = useState(false);
  const current = slides[active];
  const touchStartX = useRef<number | null>(null);

  const mediaFingerprint = images.map((img) => img.id).join(',');

  useEffect(() => {
    setActive(0);
  }, [mediaFingerprint]);

  const go = useCallback((dir: -1 | 1) => {
    setActive((i) => (i + dir + slides.length) % slides.length);
  }, [slides.length]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return;
    const dx = (e.changedTouches[0]?.clientX ?? touchStartX.current) - touchStartX.current;
    if (Math.abs(dx) >= 40) go(dx < 0 ? 1 : -1);
    touchStartX.current = null;
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!fullscreen) return;
      if (e.key === 'Escape') setFullscreen(false);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, go]);

  if (!slides.length) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-2xl bg-surface-mist text-surface-ink-muted">
        No media available
      </div>
    );
  }

  const thumbs = slides.length > 1 && (
    <div
      className="flex gap-2 overflow-x-auto pb-1 lg:w-20 lg:shrink-0 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto lg:pb-0"
      role="tablist"
      aria-label="Product images"
    >
      {slides.map((slide, i) => (
        <button
          key={slide.id}
          type="button"
          role="tab"
          aria-selected={active === i}
          aria-label={`View slide ${i + 1}`}
          onClick={() => setActive(i)}
          className={cn(
            'relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border-2 bg-surface-mist transition-colors lg:h-20 lg:w-20',
            active === i ? 'border-spark-500' : 'border-transparent hover:border-surface-ink/15',
          )}
        >
          {slide.type === 'video' ? (
            <div className="flex h-full items-center justify-center">
              <Play className="h-4 w-4 text-surface-ink-muted" />
            </div>
          ) : (
            <Image src={slide.url} alt="" fill className="object-cover" sizes="80px" unoptimized={!isOptimizableImageHost(slide.url)} />
          )}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-3 lg:flex-row-reverse">
      <div className="flex-1 space-y-3 lg:sticky lg:top-24 lg:self-start">
        <div
          className="group relative -mx-4 aspect-square overflow-hidden bg-white md:mx-0 md:rounded-2xl md:bg-surface-mist"
          onMouseEnter={() => setZooming(true)}
          onMouseLeave={() => setZooming(false)}
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          <AnimatePresence mode="wait">
            <motion.div
              key={current?.id ?? active}
              initial={reducedMotion ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0 }}
              className="relative h-full w-full"
            >
              {current?.type === 'video' ? (
                <div className="relative flex h-full items-center justify-center bg-surface-ink">
                  {current.thumbnailUrl ? (
                    <Image src={current.thumbnailUrl} alt={current.alt ?? name} fill className="object-cover opacity-60" sizes="(max-width: 1024px) 100vw, 50vw" unoptimized={!isOptimizableImageHost(current.thumbnailUrl)} />
                  ) : null}
                  <a href={current.url} target="_blank" rel="noopener noreferrer" className="absolute inset-0 flex items-center justify-center" aria-label="Play product video">
                    <span className="flex h-16 w-16 items-center justify-center rounded-full bg-spark-500 text-surface-ink shadow-lg">
                      <Play className="h-8 w-8 fill-current" />
                    </span>
                  </a>
                </div>
              ) : current ? (
                <Image
                  src={current.url}
                  alt={current.alt ?? name}
                  fill
                  priority
                  className={cn('object-contain md:p-3 transition-transform duration-300 ease-out', zooming && 'md:scale-150')}
                  sizes="(max-width: 1024px) 100vw, 50vw"
                  unoptimized={!isOptimizableImageHost(current.url)}
                />
              ) : null}
            </motion.div>
          </AnimatePresence>

          {discount != null && discount > 0 && (
            <span className="absolute left-3 top-3 z-10 rounded-md bg-joy-600 px-2 py-1 text-[11px] font-bold uppercase tracking-wide text-white">
              {discount}% Off
            </span>
          )}

          <button
            type="button"
            aria-label="View fullscreen"
            onClick={() => setFullscreen(true)}
            className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full border border-surface-ink/10 bg-white/90 text-surface-ink opacity-0 shadow-sm backdrop-blur transition-opacity group-hover:opacity-100 focus-visible:opacity-100"
          >
            <Expand className="h-4 w-4" />
          </button>

          {slides.length > 1 && (
            <>
              {/* Arrow buttons hidden on mobile — swipe with finger instead (touch handlers above) */}
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => go(-1)}
                className="absolute left-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-surface-ink/10 bg-white/90 text-surface-ink shadow-sm backdrop-blur md:grid"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={() => go(1)}
                className="absolute right-2 top-1/2 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-surface-ink/10 bg-white/90 text-surface-ink shadow-sm backdrop-blur md:grid"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* Mobile: Flipkart-style dot indicators */}
        {slides.length > 1 && (
          <div className="flex justify-center gap-1.5 py-1 md:hidden" role="tablist" aria-label="Product images">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                role="tab"
                aria-selected={active === i}
                aria-label={`View slide ${i + 1}`}
                onClick={() => setActive(i)}
                className={cn(
                  'h-1.5 shrink-0 rounded-full transition-all duration-200',
                  active === i ? 'w-5 bg-spark-500' : 'w-1.5 bg-surface-ink/25',
                )}
              />
            ))}
          </div>
        )}
      </div>

      {slides.length > 1 && <div className="hidden lg:block">{thumbs}</div>}

      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent className="max-w-4xl bg-surface-cloud p-0">
          {current?.type === 'image' && (
            <div className="relative aspect-square w-full">
              <Image src={current.url} alt={current.alt ?? name} fill className="object-contain" sizes="100vw" unoptimized={!isOptimizableImageHost(current.url)} />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
