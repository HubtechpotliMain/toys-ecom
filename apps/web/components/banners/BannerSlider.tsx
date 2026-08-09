'use client';

import { useCallback, useEffect, useState } from 'react';
import type { BannerItemDto, BannerSliderSettings } from '@repo/types';
import { DEFAULT_SLIDER_SETTINGS } from '@repo/types';
import { BannerCard } from './BannerCard';
import { cn } from '@/lib/utils';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface BannerSliderProps {
  items: BannerItemDto[];
  settings?: Partial<BannerSliderSettings> | Record<string, unknown>;
  priorityFirst?: boolean;
  className?: string;
  autoScroll?: boolean;
  compact?: boolean;
  aspectClassName?: string;
}

export function BannerSlider({
  items,
  settings,
  priorityFirst = false,
  className,
  autoScroll = false,
  compact = false,
  aspectClassName,
}: BannerSliderProps) {
  const cfg = { ...DEFAULT_SLIDER_SETTINGS, ...(settings ?? {}) } as BannerSliderSettings;
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);
  const count = items.length;

  const go = useCallback(
    (next: number) => {
      if (count === 0) return;
      if (cfg.loop) {
        setIndex(((next % count) + count) % count);
      } else {
        setIndex(Math.max(0, Math.min(count - 1, next)));
      }
    },
    [cfg.loop, count],
  );

  useEffect(() => {
    if ((!cfg.autoplay && !autoScroll) || paused || count <= 1) return;
    const id = window.setInterval(() => go(index + 1), cfg.delay);
    return () => window.clearInterval(id);
  }, [autoScroll, cfg.autoplay, cfg.delay, count, go, index, paused]);

  useEffect(() => {
    if (!cfg.keyboard || count <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') go(index - 1);
      if (e.key === 'ArrowRight') go(index + 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [cfg.keyboard, count, go, index]);

  if (count === 0) return null;
  if (count === 1) {
    return (
      <BannerCard
        item={items[0]!}
        priority={priorityFirst}
        className={className}
        compact={compact}
        aspectClassName={aspectClassName}
      />
    );
  }

  let touchStartX = 0;

  return (
    <div
      className={cn('relative w-full min-w-0 max-w-full overflow-hidden', className)}
      onMouseEnter={() => cfg.pauseOnHover && setPaused(true)}
      onMouseLeave={() => cfg.pauseOnHover && setPaused(false)}
      onTouchStart={
        cfg.touchSwipe
          ? (e) => {
              touchStartX = e.touches[0]?.clientX ?? 0;
            }
          : undefined
      }
      onTouchEnd={
        cfg.touchSwipe
          ? (e) => {
              const endX = e.changedTouches[0]?.clientX ?? 0;
              const delta = endX - touchStartX;
              if (Math.abs(delta) > 40) go(delta < 0 ? index + 1 : index - 1);
            }
          : undefined
      }
    >
      <div
        className="flex w-full min-w-0 transition-transform ease-out"
        style={{
          transform: `translateX(-${index * 100}%)`,
          transitionDuration: `${cfg.transitionSpeed}ms`,
        }}
      >
        {items.map((item, i) => (
          <div key={item.id} className="w-full min-w-0 shrink-0">
            <BannerCard
              item={item}
              priority={priorityFirst && i === 0}
              compact={compact}
              aspectClassName={aspectClassName}
            />
          </div>
        ))}
      </div>

      {cfg.navigation ? (
        <>
          <button
            type="button"
            aria-label="Previous banner"
            className="absolute left-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white backdrop-blur-sm"
            onClick={() => go(index - 1)}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            aria-label="Next banner"
            className="absolute right-3 top-1/2 z-10 -translate-y-1/2 rounded-full bg-black/40 p-2 text-white backdrop-blur-sm"
            onClick={() => go(index + 1)}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      ) : null}

      {cfg.pagination ? (
        <div className="absolute bottom-4 left-1/2 z-10 flex -translate-x-1/2 gap-2">
          {items.map((item, i) => (
            <button
              key={item.id}
              type="button"
              aria-label={`Go to slide ${i + 1}`}
              className={cn(
                'h-2 w-2 rounded-full transition-colors',
                i === index ? 'bg-white' : 'bg-white/40',
              )}
              onClick={() => setIndex(i)}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}
