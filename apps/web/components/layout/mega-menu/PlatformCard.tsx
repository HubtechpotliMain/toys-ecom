'use client';

import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';
import { CollectionLinks } from '@/components/layout/mega-menu/CollectionLinks';
import type { StationPlatform } from '@/lib/mega-menu-stations';
import { cn } from '@/lib/utils';

interface PlatformCardProps {
  platform: StationPlatform;
  isActive: boolean;
  tabIndex: number;
  onActivate: () => void;
  onKeyNavigate: (direction: 'left' | 'right' | 'up' | 'down') => void;
  cardRef: (el: HTMLDivElement | null) => void;
}

export function PlatformCard({
  platform,
  isActive,
  tabIndex,
  onActivate,
  onKeyNavigate,
  cardRef,
}: PlatformCardProps) {
  const handleKeyDown = (e: React.KeyboardEvent) => {
    switch (e.key) {
      case 'ArrowLeft':
        e.preventDefault();
        onKeyNavigate('left');
        break;
      case 'ArrowRight':
        e.preventDefault();
        onKeyNavigate('right');
        break;
      case 'ArrowUp':
        e.preventDefault();
        onKeyNavigate('up');
        break;
      case 'ArrowDown':
        e.preventDefault();
        onKeyNavigate('down');
        break;
      default:
        break;
    }
  };

  return (
    <div
      ref={cardRef}
      role="group"
      aria-label={`${platform.title} platform`}
      tabIndex={tabIndex}
      onMouseEnter={onActivate}
      onFocus={onActivate}
      onKeyDown={handleKeyDown}
      className={cn(
        'flex h-full flex-col rounded-friendly border p-5 outline-none',
        'transition-[transform,box-shadow,background-color,border-color] duration-swift ease-delight',
        isActive
          ? '-translate-y-0.5 border-joy-300/60 bg-joy-50/50 shadow-lift'
          : 'border-border/30 bg-surface-snow/60 hover:border-border/50 hover:bg-surface-snow',
        'focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2',
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5',
            'text-[10px] font-semibold uppercase tracking-[0.18em]',
            isActive ? 'bg-spark-500 text-surface-ink' : 'bg-surface-mist text-surface-ink-muted',
          )}
        >
          <MapPin className="h-3 w-3" aria-hidden />
          Platform {platform.number}
        </span>
      </div>

      <h3 className="mt-3 font-display text-[28px] font-bold leading-tight tracking-tight text-surface-ink">
        {platform.title}
      </h3>

      <p className="mt-2 text-base leading-relaxed text-surface-ink-muted">{platform.description}</p>

      <Link
        href={platform.ctaHref}
        className={cn(
          'mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-joy-700',
          'transition-colors duration-swift hover:text-joy-800',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2 rounded-button',
        )}
      >
        {platform.ctaLabel}
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>

      <CollectionLinks collections={platform.collections} platformId={platform.id} />
    </div>
  );
}
