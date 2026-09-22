'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useRef, useState, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { ContentSectionDto, ContentSectionItemDto } from '@repo/types';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface Props {
  section: ContentSectionDto;
}

function CarouselCard({ item, index }: { item: ContentSectionItemDto; index: number }) {
  const href = item.resolvedUrl ?? item.customUrl ?? '#';
  const imgSrc = item.imageUrl;

  const inner = (
    <div className="group relative flex min-w-[200px] shrink-0 snap-start flex-col overflow-hidden rounded-2xl border border-black/[0.06] bg-surface-snow shadow-soft transition-all duration-200 ease-out hover:-translate-y-1 hover:shadow-lift focus-visible:-translate-y-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 sm:min-w-[220px] md:min-w-0 md:flex-1">
      {/* Image */}
      <div className="relative aspect-[3/4] w-full overflow-hidden bg-muted">
        {imgSrc ? (
          <Image
            src={imgSrc}
            alt={item.title ?? ''}
            fill
            className="object-cover transition-transform duration-300 group-hover:scale-105"
            sizes="(max-width: 640px) 200px, (max-width: 1024px) 25vw, 220px"
            loading={index < 4 ? 'eager' : 'lazy'}
            unoptimized={!isOptimizableImageHost(imgSrc)}
          />
        ) : (
          <div className="flex h-full items-center justify-center bg-muted text-muted-foreground">
            <span className="text-3xl">🖼️</span>
          </div>
        )}
        {item.badge && (
          <span className="absolute left-3 top-3 rounded-full bg-spark-500 px-2.5 py-0.5 text-xs font-semibold text-surface-ink shadow">
            {item.badge}
          </span>
        )}
      </div>

      {/* Label */}
      <div className="flex items-center justify-between px-4 py-3">
        <div className="min-w-0">
          {item.title && (
            <p className="truncate text-sm font-semibold text-foreground">{item.title}</p>
          )}
          {item.subtitle && (
            <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.subtitle}</p>
          )}
        </div>
        <ChevronRight className="ml-2 h-4 w-4 shrink-0 text-joy-500 transition-transform group-hover:translate-x-0.5" aria-hidden />
      </div>
    </div>
  );

  if (href === '#') return <div key={item.id}>{inner}</div>;
  return (
    <Link
      key={item.id}
      href={href}
      target={item.openInNewTab ? '_blank' : undefined}
      rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
      aria-label={item.title ?? undefined}
    >
      {inner}
    </Link>
  );
}

export function ImageCardCarouselSection({ section }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const items = section.items.filter((i) => i.isActive);

  const updateScrollState = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    setCanScrollLeft(el.scrollLeft > 4);
    setCanScrollRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 4);
  }, []);

  const scroll = (dir: 'left' | 'right') => {
    const el = scrollRef.current;
    if (!el) return;
    const card = el.querySelector('[class*="min-w"]') as HTMLElement | null;
    const step = card ? card.offsetWidth + 12 : 240;
    el.scrollBy({ left: dir === 'left' ? -step * 2 : step * 2, behavior: 'smooth' });
  };

  if (!items.length) return null;

  return (
    <section
      className="overflow-hidden py-12 md:py-16"
      aria-label={section.title ?? section.name}
      style={(section.backgroundStyle as React.CSSProperties) ?? undefined}
    >
      <div className="container mx-auto px-4">
        {/* Header */}
        {(section.config as Record<string, unknown>)?.['showTitle'] !== false && (
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              {section.title && (
                <h2 className="font-display text-2xl font-bold tracking-tight text-foreground md:text-3xl">
                  {section.title}
                </h2>
              )}
              {section.subtitle &&
                (section.config as Record<string, unknown>)?.['showSubtitle'] !== false && (
                  <p className="mt-1 text-sm text-muted-foreground md:text-base">{section.subtitle}</p>
                )}
            </div>

            {/* Desktop arrows */}
            <div className="hidden gap-2 md:flex" role="group" aria-label="Scroll carousel">
              <button
                onClick={() => scroll('left')}
                disabled={!canScrollLeft}
                aria-label="Scroll left"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-background text-foreground shadow-soft transition hover:bg-muted disabled:opacity-30"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => scroll('right')}
                disabled={!canScrollRight}
                aria-label="Scroll right"
                className="flex h-9 w-9 items-center justify-center rounded-full border border-black/10 bg-background text-foreground shadow-soft transition hover:bg-muted disabled:opacity-30"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Scrollable row */}
        <div className="relative -mx-4 px-4 md:mx-0 md:px-0">
          <div
            ref={scrollRef}
            onScroll={updateScrollState}
            className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 scrollbar-thin md:grid md:gap-4 md:overflow-visible"
            style={{
              gridTemplateColumns: `repeat(${Math.min(items.length, 4)}, 1fr)`,
            }}
          >
            {items.map((item, i) => (
              <CarouselCard key={item.id} item={item} index={i} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
