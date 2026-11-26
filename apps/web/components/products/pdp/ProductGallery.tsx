'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Expand, ImageOff, Play } from 'lucide-react';
import { Dialog, DialogContent } from '@repo/ui/dialog';
import type { ProductImageDetail, ProductVideo } from '@repo/types';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';
import { renditionSources } from '@/lib/rendition-sources';
import { RenditionImage } from '@/components/performance/RenditionImage';
import { GALLERY_SLIDE_SIZES } from './gallery-sizes';
import type { CardImageSources } from '@/lib/card-image';
import { resolveActiveIndex, swipeDirection, wrapIndex } from './gallery-navigation';

interface ProductGalleryProps {
  name: string;
  images: ProductImageDetail[];
  videos?: ProductVideo[];
  /**
   * Media id the hero should jump to. Supplied by the variant selector: when
   * the shopper picks a colour the hero moves to that colour's primary photo.
   * Null means "leave the hero alone" (variant owns no image of its own).
   */
  focusMediaId?: string | null;
}

type Slide =
  | {
      kind: 'image';
      id: string;
      url: string;
      alt: string;
      /** Stored renditions for the slide (webp/1280 max) and the 80px rail. */
      detail: CardImageSources | null;
      thumb: CardImageSources | null;
    }
  | { kind: 'video'; id: string; url: string; thumbnailUrl: string | null; alt: string };

/**
 * Product media gallery.
 *
 * State model — three separate concepts, deliberately never collapsed:
 *
 *   images/videos  the COMPLETE product gallery. Every variant's photos, always.
 *                  Selecting a colour does not remove anything from here.
 *   activeId       which slide is showing. The only navigation state.
 *   focusMediaId   where the *variant selector* wants the hero to be.
 *
 * `activeIndex` is derived from `activeId` in the same render, so a media set
 * that changes identity can never leave the index pointing outside the array.
 * `focusMediaId` is applied during render (React's documented "adjust state
 * when a prop changes" pattern) rather than from an effect, so a swatch click
 * never produces a frame where the swatch and the hero disagree — and never
 * scrolls the page.
 *
 * Every slide stays mounted in a translated track rather than being swapped
 * through an unmount/mount transition — that is what used to flash white
 * between swipes while the incoming <Image> decoded.
 */
export function ProductGallery({
  name,
  images,
  videos = [],
  focusMediaId = null,
}: ProductGalleryProps) {
  const slides = useMemo<Slide[]>(
    () => [
      ...images.map((img) => ({
        kind: 'image' as const,
        id: img.id,
        url: img.url,
        alt: img.alt ?? name,
        detail: renditionSources(img.url, img.variants, 'detail', img.width),
        thumb: renditionSources(img.url, img.variants, 'thumb', img.width),
      })),
      ...videos.map((v) => ({
        kind: 'video' as const,
        id: v.id,
        url: v.url,
        thumbnailUrl: v.thumbnailUrl ?? null,
        alt: v.title ?? name,
      })),
    ],
    [images, videos, name],
  );

  const [activeId, setActiveId] = useState<string | null>(focusMediaId);
  const [fullscreen, setFullscreen] = useState(false);
  const [zooming, setZooming] = useState(false);
  const [dragX, setDragX] = useState(0);
  // Media whose <img> fired onError — a dead CDN URL used to leave a silent
  // white square with no explanation, indistinguishable from a slow load.
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  const markFailed = useCallback(
    (id: string) => setFailed((prev) => (prev.has(id) ? prev : new Set(prev).add(id))),
    [],
  );

  // Follow the variant selector. Compared against the last focus we honoured,
  // not against activeId — so the shopper stays free to browse other colours'
  // thumbnails afterwards without the gallery yanking them back.
  const [lastFocus, setLastFocus] = useState<string | null>(focusMediaId);
  if (focusMediaId !== lastFocus) {
    setLastFocus(focusMediaId);
    if (focusMediaId) setActiveId(focusMediaId);
  }

  // Derived, never stored: an id that no longer exists resolves to slide 0.
  const activeIndex = useMemo(
    () => resolveActiveIndex(slides.map((s) => s.id), activeId),
    [slides, activeId],
  );

  const current = slides[activeIndex];
  const count = slides.length;

  const goTo = useCallback(
    (index: number) => {
      const next = slides[wrapIndex(index, count)];
      if (next) setActiveId(next.id);
    },
    [slides, count],
  );

  const go = useCallback((dir: -1 | 1) => goTo(activeIndex + dir), [goTo, activeIndex]);

  // --- touch / drag -------------------------------------------------------
  const touchStartX = useRef<number | null>(null);
  const touchStartY = useRef<number | null>(null);
  const axis = useRef<'x' | 'y' | null>(null);
  // The gesture's own offset. `dragX` state exists purely to drive the
  // transform; reading it back in touchend would lag by a render, and a quick
  // flick whose move+end land in one React batch would be dropped.
  const dragRef = useRef(0);

  const setDrag = (v: number) => {
    dragRef.current = v;
    setDragX(v);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
    touchStartY.current = e.touches[0]?.clientY ?? null;
    axis.current = null;
    setDrag(0);
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartX.current === null || touchStartY.current === null) return;
    // A second finger means a pinch-zoom, never a swipe: drop the gesture so
    // zooming in on the box does not also flip to the next photo.
    if (e.touches.length > 1) {
      touchStartX.current = null;
      touchStartY.current = null;
      axis.current = null;
      setDrag(0);
      return;
    }
    const dx = (e.touches[0]?.clientX ?? 0) - touchStartX.current;
    const dy = (e.touches[0]?.clientY ?? 0) - touchStartY.current;
    // Lock the gesture axis once so a vertical page scroll never drags slides.
    if (axis.current === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      axis.current = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
    }
    if (axis.current !== 'x') return;
    // Resist dragging past the ends instead of hard-stopping.
    const atEdge = (dx > 0 && activeIndex === 0) || (dx < 0 && activeIndex === count - 1);
    setDrag(atEdge ? dx * 0.25 : dx);
  };

  const handleTouchEnd = () => {
    const dir = swipeDirection(dragRef.current, axis.current === 'x');
    if (dir !== 0) go(dir);
    setDrag(0);
    touchStartX.current = null;
    touchStartY.current = null;
    axis.current = null;
  };

  // --- keyboard -----------------------------------------------------------
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false);
      if (e.key === 'ArrowLeft') go(-1);
      if (e.key === 'ArrowRight') go(1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen, go]);

  const onViewportKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    }
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    }
  };

  if (!count) {
    return (
      <div className="flex aspect-square items-center justify-center rounded-2xl border border-surface-ink/8 bg-surface-mist text-sm text-surface-ink-muted">
        No images available for this product
      </div>
    );
  }

  const hasMany = count > 1;

  const thumbRail = (
    <div
      className="flex gap-2.5 overflow-x-auto pb-1 lg:w-[4.5rem] lg:shrink-0 lg:flex-col lg:overflow-x-visible lg:overflow-y-auto lg:pb-0"
      role="tablist"
      aria-label="Product images"
    >
      {slides.map((slide, i) => (
        <button
          key={slide.id}
          type="button"
          role="tab"
          aria-selected={activeIndex === i}
          aria-label={
            slide.kind === 'video' ? `Play video ${i + 1}` : `Show image ${i + 1} of ${count}`
          }
          onClick={() => setActiveId(slide.id)}
          className={cn(
            'relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border bg-white transition-colors lg:h-[4.5rem] lg:w-[4.5rem]',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-spark-500 focus-visible:ring-offset-1',
            activeIndex === i
              ? 'border-spark-500 ring-1 ring-spark-500'
              : 'border-surface-ink/10 hover:border-surface-ink/30',
          )}
        >
          {slide.kind === 'video' && !slide.thumbnailUrl ? (
            <span className="flex h-full items-center justify-center">
              <Play className="h-4 w-4 text-surface-ink-muted" />
            </span>
          ) : slide.kind === 'image' ? (
            <RenditionImage sources={slide.thumb} alt="" sizes="80px" className="object-cover" />
          ) : (
            <Image
              src={slide.thumbnailUrl!}
              alt=""
              fill
              className="object-cover"
              sizes="80px"
              unoptimized={!isOptimizableImageHost(slide.thumbnailUrl!)}
            />
          )}
          {slide.kind === 'video' && slide.thumbnailUrl ? (
            <span className="absolute inset-0 grid place-items-center bg-surface-ink/30">
              <Play className="h-4 w-4 fill-white text-white" />
            </span>
          ) : null}
        </button>
      ))}
    </div>
  );

  return (
    <div className="flex flex-col gap-3 lg:flex-row-reverse lg:items-start">
      <div className="flex-1 md:space-y-3">
        {/* touch-pan-y alone (`touch-action: pan-y`) also switched off
            pinch-zoom on the photo — the one gesture a parent uses to read the
            small print on a toy box. pinch-zoom is added back alongside it;
            horizontal swipes still belong to the carousel. */}
        <div
          className="group relative aspect-square touch-pan-y touch-pinch-zoom overflow-hidden bg-white md:rounded-xl md:border md:border-surface-ink/8"
          onMouseEnter={() => setZooming(true)}
          onMouseLeave={() => setZooming(false)}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onKeyDown={onViewportKeyDown}
          role="group"
          aria-roledescription="carousel"
          aria-label={`${name} — image ${activeIndex + 1} of ${count}`}
          tabIndex={0}
        >
          {/* One track holding every slide. Nothing unmounts between slides, so
              a swipe reveals an already-decoded image instead of a blank frame. */}
          <div
            className={cn(
              'flex h-full w-full',
              dragX === 0 && 'transition-transform duration-300 ease-out motion-reduce:transition-none',
            )}
            style={{ transform: `translate3d(calc(${-activeIndex * 100}% + ${dragX}px), 0, 0)` }}
          >
            {slides.map((slide, i) => {
              const near = Math.abs(i - activeIndex) <= 1;
              return (
                <div key={slide.id} className="relative h-full w-full shrink-0 grow-0 basis-full">
                  {slide.kind === 'video' ? (
                    <div className="relative flex h-full items-center justify-center bg-surface-ink">
                      {slide.thumbnailUrl ? (
                        <Image
                          src={slide.thumbnailUrl}
                          alt={slide.alt}
                          fill
                          className="object-cover opacity-60"
                          sizes="(max-width: 1024px) 100vw, 50vw"
                          unoptimized={!isOptimizableImageHost(slide.thumbnailUrl)}
                        />
                      ) : null}
                      <a
                        href={slide.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="absolute inset-0 flex items-center justify-center"
                        aria-label="Play product video"
                        tabIndex={i === activeIndex ? 0 : -1}
                      >
                        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-spark-500 text-surface-ink shadow-lg">
                          <Play className="h-8 w-8 fill-current" />
                        </span>
                      </a>
                    </div>
                  ) : failed.has(slide.id) ? (
                    <div className="flex h-full flex-col items-center justify-center gap-1 bg-surface-mist px-6 text-center">
                      <ImageOff className="h-6 w-6 text-surface-ink-muted" aria-hidden />
                      <p className="text-xs text-surface-ink-muted">This image could not be loaded</p>
                    </div>
                  ) : (
                    <RenditionImage
                      sources={slide.detail}
                      alt={slide.alt}
                      onUnavailable={() => markFailed(slide.id)}
                      // First slide is the LCP candidate; its immediate
                      // neighbours are preloaded so a swipe never waits on a
                      // network round trip. The rest stay lazy. Slides load
                      // the stored renditions (<=1280px webp), never the
                      // multi-megapixel original unless every rendition fails.
                      priority={i === 0}
                      loading={near ? 'eager' : 'lazy'}
                      className={cn(
                        'object-contain transition-transform duration-300 ease-out md:p-3',
                        zooming && i === activeIndex && 'md:scale-150',
                      )}
                      sizes={GALLERY_SLIDE_SIZES}
                    />
                  )}
                </div>
              );
            })}
          </div>

          <button
            type="button"
            aria-label="View fullscreen"
            onClick={() => setFullscreen(true)}
            className="absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full border border-surface-ink/10 bg-white/90 text-surface-ink shadow-sm backdrop-blur transition-opacity md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100"
          >
            <Expand className="h-4 w-4" />
          </button>

          {hasMany && (
            <>
              {/* Desktop arrows. On touch the gesture is the control. */}
              <button
                type="button"
                aria-label="Previous image"
                onClick={() => go(-1)}
                className="absolute left-2 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-surface-ink/10 bg-white/90 text-surface-ink shadow-sm backdrop-blur transition-colors hover:bg-white md:grid"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                aria-label="Next image"
                onClick={() => go(1)}
                className="absolute right-2 top-1/2 z-10 hidden h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-surface-ink/10 bg-white/90 text-surface-ink shadow-sm backdrop-blur transition-colors hover:bg-white md:grid"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* Mobile pagination dots — the only position indicator on phones. A
            "1/4" pill on the photo used to repeat exactly what the dots say,
            over the product. Each dot sits in a 24×24px button (the WCAG 2.5.8
            minimum) so it can be tapped; the visible mark stays small. The active dot is ink, not
            yellow: on white, yellow is too faint to read as "you are here". */}
        {hasMany && (
          <div className="flex justify-center md:hidden" role="tablist" aria-label="Product images">
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={activeIndex === i}
                aria-label={`Show image ${i + 1} of ${count}`}
                onClick={() => setActiveId(slide.id)}
                className="grid h-6 min-w-6 shrink-0 place-items-center"
              >
                <span
                  aria-hidden
                  className={cn(
                    'block h-1.5 rounded-full transition-all duration-200 motion-reduce:transition-none',
                    activeIndex === i ? 'w-4 bg-surface-ink' : 'w-1.5 bg-surface-ink/25',
                  )}
                />
              </button>
            ))}
          </div>
        )}

        {/* Tablet thumbnail strip — the rail below only appears from lg up. */}
        {hasMany && <div className="hidden md:block lg:hidden">{thumbRail}</div>}
      </div>

      {hasMany && <div className="hidden lg:block">{thumbRail}</div>}

      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent className="max-w-5xl bg-surface-cloud p-0">
          <div
            className="relative aspect-square w-full touch-pan-y touch-pinch-zoom"
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
          >
            {current?.kind === 'image' ? (
              <RenditionImage
                sources={current.detail}
                alt={current.alt}
                className="object-contain"
                sizes="(max-width: 1024px) 100vw, 1024px"
                priority
              />
            ) : current?.thumbnailUrl ? (
              <Image
                src={current.thumbnailUrl}
                alt={current.alt}
                fill
                className="object-contain"
                sizes="100vw"
                unoptimized={!isOptimizableImageHost(current.thumbnailUrl)}
              />
            ) : null}
            {hasMany && (
              <>
                <button
                  type="button"
                  aria-label="Previous image"
                  onClick={() => go(-1)}
                  className="absolute left-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-surface-ink/10 bg-white/90 text-surface-ink shadow-sm"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next image"
                  onClick={() => go(1)}
                  className="absolute right-3 top-1/2 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full border border-surface-ink/10 bg-white/90 text-surface-ink shadow-sm"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-surface-ink/70 px-2.5 py-0.5 text-xs font-medium text-white">
                  {activeIndex + 1}/{count}
                </span>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
