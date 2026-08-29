'use client';

import { useState, useCallback, useEffect, useRef } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface BannerSlide {
  id: string;
  title: string;
  subtitle?: string;
  ctaText: string;
  ctaHref: string;
  bgColor: string;
  textColor?: string;
  image?: string;
}

const DEFAULT_SLIDES: BannerSlide[] = [
  {
    id: 'toys-sale',
    title: 'BIG TOYS. BIG ADVENTURES.',
    subtitle: 'Up to 50% Off on Kids\u2019 Favorites',
    ctaText: 'SHOP NOW',
    ctaHref: '/products?sort=discount',
    bgColor: 'hsl(var(--color-spark-500))',
    textColor: '#111827',
  },
  {
    id: 'new-arrivals',
    title: 'New Arrivals This Week',
    subtitle: 'Explore the latest toys just landed',
    ctaText: 'VIEW NEW ARRIVALS',
    ctaHref: '/collections/new-arrivals',
    bgColor: 'hsl(var(--color-trust-500))',
    textColor: '#ffffff',
  },
  {
    id: 'educational',
    title: 'Learn While You Play',
    subtitle: 'STEM & Educational Toys Collection',
    ctaText: 'SHOP EDUCATIONAL',
    ctaHref: '/products?category=educational',
    bgColor: 'hsl(var(--color-forest-500))',
    textColor: '#ffffff',
  },
];

interface MarketplaceHeroBannerProps {
  slides?: BannerSlide[];
}

export function MarketplaceHeroBanner({ slides = DEFAULT_SLIDES }: MarketplaceHeroBannerProps) {
  const [current, setCurrent] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setPrefersReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setPrefersReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const startAutoplay = useCallback(() => {
    if (prefersReducedMotion || slides.length <= 1) return;
    intervalRef.current = setInterval(() => {
      setCurrent((prev) => (prev + 1) % slides.length);
    }, 5000);
  }, [prefersReducedMotion, slides.length]);

  const stopAutoplay = useCallback(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (isPlaying) startAutoplay();
    return stopAutoplay;
  }, [isPlaying, startAutoplay, stopAutoplay]);

  const goTo = useCallback(
    (index: number) => {
      stopAutoplay();
      setCurrent(index);
      if (isPlaying) startAutoplay();
    },
    [stopAutoplay, startAutoplay, isPlaying],
  );

  const prev = () => goTo((current - 1 + slides.length) % slides.length);
  const next = () => goTo((current + 1) % slides.length);
  const togglePlay = () => setIsPlaying((p) => !p);

  const slide = slides[current];
  if (!slide) return null;

  return (
    <section
      className="relative w-full overflow-hidden md:px-4 lg:px-6"
      aria-roledescription="carousel"
      aria-label="Promotional banners"
      onMouseEnter={stopAutoplay}
      onMouseLeave={() => isPlaying && startAutoplay()}
    >
      <div
        className="flex h-[140px] items-center justify-center px-6 transition-colors duration-mp-fast sm:h-[180px] md:h-[220px] lg:h-[260px]"
        style={{ backgroundColor: slide.bgColor, color: slide.textColor ?? '#ffffff' }}
        role="group"
        aria-roledescription="slide"
        aria-label={`${current + 1} of ${slides.length}: ${slide.title}`}
      >
        <div className="mp-container flex w-full items-center justify-between">
          <div className="max-w-lg">
            <h2 className="text-xl font-bold leading-tight sm:text-xl md:text-2xl lg:text-3xl">
              {slide.title}
            </h2>
            {slide.subtitle && (
              <p className="mt-1 text-sm opacity-90 sm:text-base">
                {slide.subtitle}
              </p>
            )}
            <Link
              href={slide.ctaHref}
              className="mp-btn-primary mt-3 inline-flex sm:mt-4"
              style={{
                background: slide.textColor === '#ffffff' ? '#ffffff' : 'hsl(var(--surface-ink))',
                color: slide.textColor === '#ffffff' ? slide.bgColor : '#ffffff',
              }}
            >
              {slide.ctaText}
            </Link>
          </div>

          {slide.image && (
            <div className="hidden shrink-0 md:block">
              <Image
                src={slide.image}
                alt=""
                width={300}
                height={220}
                className="h-auto max-h-[220px] w-auto object-contain"
                priority={current === 0}
                unoptimized={!isOptimizableImageHost(slide.image)}
              />
            </div>
          )}
        </div>
      </div>

      {/* Navigation arrows */}
      {slides.length > 1 && (
        <>
          <button
            type="button"
            onClick={prev}
            className="absolute left-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/20 text-white transition-colors hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Previous slide"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={next}
            className="absolute right-2 top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/20 text-white transition-colors hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label="Next slide"
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      {/* Bottom controls: dots + pause */}
      {slides.length > 1 && (
        <div className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-2">
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => goTo(i)}
              className={cn(
                'h-2 rounded-full transition-all duration-mp-instant',
                i === current ? 'w-6 bg-white' : 'w-2 bg-white/50 hover:bg-white/70',
              )}
              aria-label={`Go to slide ${i + 1}`}
              aria-current={i === current ? 'true' : undefined}
            />
          ))}
          <button
            type="button"
            onClick={togglePlay}
            className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-black/20 text-white hover:bg-black/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            aria-label={isPlaying ? 'Pause auto-rotation' : 'Play auto-rotation'}
          >
            {isPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
          </button>
        </div>
      )}
    </section>
  );
}
