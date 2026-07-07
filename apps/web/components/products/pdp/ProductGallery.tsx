'use client';

import { useCallback, useEffect, useState } from 'react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Expand, Play, Box } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Dialog, DialogContent } from '@repo/ui/dialog';
import { Badge } from '@repo/ui/badge';
import { usePrefersReducedMotion } from '@repo/ui/motion';
import type { ProductImageDetail, ProductVideo } from '@repo/types';
import { cn } from '@/lib/utils';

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

  const go = useCallback((dir: -1 | 1) => {
    setActive((i) => (i + dir + slides.length) % slides.length);
  }, [slides.length]);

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
      <div className="flex aspect-square items-center justify-center rounded-xl bg-muted text-muted-foreground">
        No media available
      </div>
    );
  }

  const heroImage = slides.find((s) => s.type === 'image');

  return (
    <div className="space-y-3">
      <div
        className="group relative aspect-square overflow-hidden rounded-xl bg-muted"
        onMouseEnter={() => setZooming(true)}
        onMouseLeave={() => setZooming(false)}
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
              <div className="relative flex h-full items-center justify-center bg-black">
                {current.thumbnailUrl ? (
                  <Image src={current.thumbnailUrl} alt={current.alt ?? name} fill className="object-cover opacity-60" sizes="(max-width: 1024px) 100vw, 50vw" />
                ) : null}
                <a href={current.url} target="_blank" rel="noopener noreferrer" className="absolute inset-0 flex items-center justify-center" aria-label="Play product video">
                  <span className="flex h-16 w-16 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg">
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
                className={cn('object-cover transition-transform duration-300', zooming && 'scale-150')}
                sizes="(max-width: 1024px) 100vw, 50vw"
              />
            ) : null}
          </motion.div>
        </AnimatePresence>

        {discount != null && discount > 0 && (
          <Badge className="absolute left-3 top-3 z-10" variant="destructive">-{discount}% OFF</Badge>
        )}

        <div className="absolute right-3 top-3 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
          <Button type="button" size="icon" variant="secondary" aria-label="Fullscreen" onClick={() => setFullscreen(true)}>
            <Expand className="h-4 w-4" />
          </Button>
        </div>

        {slides.length > 1 && (
          <>
            <Button type="button" size="icon" variant="secondary" className="absolute left-2 top-1/2 -translate-y-1/2" aria-label="Previous image" onClick={() => go(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button type="button" size="icon" variant="secondary" className="absolute right-2 top-1/2 -translate-y-1/2" aria-label="Next image" onClick={() => go(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </>
        )}

        <div className="absolute bottom-3 left-3 flex gap-2">
          <Badge variant="outline" className="bg-background/80 text-xs">
            <Box className="mr-1 h-3 w-3" /> 360° — Coming soon
          </Badge>
          <Badge variant="outline" className="bg-background/80 text-xs">AR — Coming soon</Badge>
        </div>
      </div>

      {slides.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Product images">
          {slides.map((slide, i) => (
            <button
              key={slide.id}
              type="button"
              role="tab"
              aria-selected={active === i}
              aria-label={`View slide ${i + 1}`}
              onClick={() => setActive(i)}
              className={cn(
                'relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 transition-colors',
                active === i ? 'border-primary' : 'border-transparent',
              )}
            >
              {slide.type === 'video' ? (
                <div className="flex h-full items-center justify-center bg-muted">
                  <Play className="h-4 w-4 text-muted-foreground" />
                </div>
              ) : (
                <Image src={slide.url} alt="" fill className="object-cover" sizes="64px" />
              )}
            </button>
          ))}
        </div>
      )}

      <Dialog open={fullscreen} onOpenChange={setFullscreen}>
        <DialogContent className="max-w-4xl p-0">
          {current?.type === 'image' && (
            <div className="relative aspect-square w-full">
              <Image src={current.url} alt={current.alt ?? name} fill className="object-contain" sizes="100vw" />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
