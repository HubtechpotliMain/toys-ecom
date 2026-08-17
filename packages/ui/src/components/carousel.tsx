'use client';

import * as React from 'react';
import useEmblaCarousel, { type UseEmblaCarouselType } from 'embla-carousel-react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../lib/utils';
import { Button } from './button';

type CarouselApi = UseEmblaCarouselType[1];

interface CarouselProps {
  children: React.ReactNode;
  className?: string;
  opts?: Parameters<typeof useEmblaCarousel>[0];
  showDots?: boolean;
  showArrows?: boolean;
  showProgress?: boolean;
  autoplayMs?: number;
  ariaLabel?: string;
}

const CarouselContext = React.createContext<{ api: CarouselApi | undefined }>({ api: undefined });

export function Carousel({
  children,
  className,
  opts,
  showDots = false,
  showArrows = true,
  showProgress = false,
  autoplayMs,
  ariaLabel = 'Carousel',
}: CarouselProps) {
  const [emblaRef, api] = useEmblaCarousel({ loop: true, ...opts });
  const [selected, setSelected] = React.useState(0);
  const [scrollSnaps, setScrollSnaps] = React.useState<number[]>([]);
  const [progress, setProgress] = React.useState(0);

  const onSelect = React.useCallback(() => {
    if (!api) return;
    setSelected(api.selectedScrollSnap());
    setProgress(api.scrollProgress());
  }, [api]);

  React.useEffect(() => {
    if (!api) return;
    setScrollSnaps(api.scrollSnapList());
    onSelect();
    api.on('select', onSelect);
    api.on('scroll', onSelect);
    api.on('reInit', onSelect);
    return () => {
      api.off('select', onSelect);
      api.off('scroll', onSelect);
      api.off('reInit', onSelect);
    };
  }, [api, onSelect]);

  React.useEffect(() => {
    if (!api || !autoplayMs) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;
    const id = window.setInterval(() => api.scrollNext(), autoplayMs);
    return () => window.clearInterval(id);
  }, [api, autoplayMs]);

  return (
    <CarouselContext.Provider value={{ api }}>
      <div className={cn('relative', className)} role="region" aria-label={ariaLabel}>
        <div ref={emblaRef} className="overflow-hidden">
          <div className="flex">{children}</div>
        </div>
        {showArrows && (
          <>
            {/* Desktop-only — on touch screens these sit right on top of the
                product image; swipe is the natural mobile interaction. */}
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="absolute left-2 top-1/2 z-10 hidden -translate-y-1/2 rounded-full shadow-soft md:flex"
              onClick={() => api?.scrollPrev()}
              aria-label="Previous slide"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="icon"
              className="absolute right-2 top-1/2 z-10 hidden -translate-y-1/2 rounded-full shadow-soft md:flex"
              onClick={() => api?.scrollNext()}
              aria-label="Next slide"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </>
        )}
        {showProgress && (
          <div className="mt-3 h-1 overflow-hidden rounded-full bg-surface-mist">
            <div
              className="h-full bg-joy-600 transition-all duration-300"
              style={{ width: `${Math.max(8, progress * 100)}%` }}
            />
          </div>
        )}
        {showDots && scrollSnaps.length > 1 && (
          <div className="mt-4 flex justify-center gap-2">
            {scrollSnaps.map((_, i) => (
              <button
                key={i}
                type="button"
                className={cn(
                  'h-2 w-2 rounded-full transition-colors',
                  i === selected ? 'bg-joy-600' : 'bg-surface-mist',
                )}
                onClick={() => api?.scrollTo(i)}
                aria-label={`Go to slide ${i + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </CarouselContext.Provider>
  );
}

export function CarouselSlide({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0 shrink-0 grow-0 basis-full', className)}>{children}</div>
  );
}

/** Default product-rail slide — viewport-relative for peek (override via className). */
export function CarouselItem({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'min-w-0 shrink-0 grow-0 basis-[78%] pl-2 sm:basis-[46%] md:basis-[31%] lg:basis-[calc(100%/4.25)]',
        className,
      )}
    >
      {children}
    </div>
  );
}
