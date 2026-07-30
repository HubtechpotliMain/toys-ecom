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
  const [visible, setVisible] = useState(false);

  const needsTrain =
    slot.enableTrainSync ||
    slot.position === 'after_train_arrival' ||
    slot.position === 'after_hero_animation';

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

  if (!visible || slot.items.length === 0) {
    if (needsTrain && trainEnabled && !visible) {
      return (
        <div
          className={className}
          style={{ minHeight: priority ? '40vh' : undefined }}
          aria-hidden
        />
      );
    }
    return null;
  }

  const layout = slot.layout;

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
        <BannerSlider items={slot.items} settings={slot.sliderSettings} priorityFirst={priority} />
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
        />
      </section>
    );
  }

  // single — if multiple items, treat as slider for hero usability
  if (slot.items.length > 1) {
    return (
      <section className={className} data-banner-slot={slot.id} data-banner-position={slot.position}>
        <BannerSlider items={slot.items} settings={slot.sliderSettings} priorityFirst={priority} />
      </section>
    );
  }

  return (
    <section className={className} data-banner-slot={slot.id} data-banner-position={slot.position}>
      <BannerCard item={slot.items[0]!} priority={priority} />
    </section>
  );
}
