'use client';

import { useEffect, useState } from 'react';
import type { BannerSlotDto } from '@repo/types';
import { BannerCard } from './BannerCard';
import { BannerGrid } from './BannerGrid';
import { BannerSlider } from './BannerSlider';
import { useTrainArrival } from './TrainArrivalContext';

interface BannerRendererProps {
  slot: BannerSlotDto;
  priority?: boolean;
  className?: string;
}

export function BannerRenderer({ slot, priority = false, className }: BannerRendererProps) {
  const { isParked, trainEnabled } = useTrainArrival();

  // Compute before useState so the initial value is correct on first render —
  // hero banners (position='hero', enableTrainSync=false) start visible
  // immediately without waiting for a post-hydration useEffect.
  const needsTrain =
    slot.enableTrainSync ||
    slot.position === 'after_train_arrival' ||
    slot.position === 'after_hero_animation';

  const [visible, setVisible] = useState(!needsTrain || !trainEnabled);

  useEffect(() => {
    if (!needsTrain || !trainEnabled) {
      setVisible(true);
      return;
    }
    if (!isParked) {
      setVisible(false);
      return;
    }
    const delay = slot.delayAfterTrainMs || 0;
    const t = window.setTimeout(() => setVisible(true), delay);
    return () => window.clearTimeout(t);
  }, [isParked, needsTrain, slot.delayAfterTrainMs, trainEnabled]);

  const isHero = slot.position === 'hero';

  if (!visible || slot.items.length === 0) {
    if (needsTrain && trainEnabled && !visible) {
      return (
        <div className={className} aria-hidden>
          {isHero ? (
            <div className="aspect-square sm:aspect-[16/9] md:aspect-[21/9] lg:aspect-[5/2] w-full" />
          ) : null}
        </div>
      );
    }
    return null;
  }

  const layout = slot.layout;
  const heroAspectClassName =
    'aspect-square sm:aspect-[16/9] md:aspect-[21/9] lg:aspect-[5/2]';
  const heroCompact = isHero;

  if (layout === 'two_column' || layout === 'three_column' || layout === 'four_grid' || layout === 'masonry') {
    return (
      <section className={className} data-banner-slot={slot.id} data-banner-position={slot.position}>
        <BannerGrid items={slot.items} layout={layout} priorityFirst={priority} />
      </section>
    );
  }

  if (layout === 'slider' || layout === 'carousel') {
    return (
      <section className={className} data-banner-slot={slot.id} data-banner-position={slot.position}>
        <BannerSlider
          items={slot.items}
          settings={slot.sliderSettings}
          priorityFirst={priority}
          compact={heroCompact}
          aspectClassName={isHero ? heroAspectClassName : undefined}
        />
      </section>
    );
  }

  if (layout === 'auto_scroll') {
    return (
      <section className={className} data-banner-slot={slot.id} data-banner-position={slot.position}>
        <BannerSlider
          items={slot.items}
          settings={slot.sliderSettings}
          priorityFirst={priority}
          autoScroll
          compact={heroCompact}
          aspectClassName={isHero ? heroAspectClassName : undefined}
        />
      </section>
    );
  }

  // single — if multiple items, treat as slider for hero usability
  if (slot.items.length > 1) {
    return (
      <section className={className} data-banner-slot={slot.id} data-banner-position={slot.position}>
        <BannerSlider
          items={slot.items}
          settings={slot.sliderSettings}
          priorityFirst={priority}
          compact={heroCompact}
          aspectClassName={isHero ? heroAspectClassName : undefined}
        />
      </section>
    );
  }

  return (
    <section className={className} data-banner-slot={slot.id} data-banner-position={slot.position}>
      <BannerCard
        item={slot.items[0]!}
        priority={priority}
        compact={heroCompact}
        aspectClassName={isHero ? heroAspectClassName : undefined}
      />
    </section>
  );
}
