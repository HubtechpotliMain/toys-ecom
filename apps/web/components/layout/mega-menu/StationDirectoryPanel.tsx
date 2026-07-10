'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { FeaturedJourneyPanel } from '@/components/layout/mega-menu/FeaturedJourneyPanel';
import { PlatformCard } from '@/components/layout/mega-menu/PlatformCard';
import { megaMenuPanelMotion } from '@/components/layout/mega-menu/MegaMenuMotion';
import { buildStationDirectory, type StationPlatform } from '@/lib/mega-menu-stations';
import type { Brand } from '@/lib/api-types';
import { cn } from '@/lib/utils';

const GRID_COLUMNS = 3;

interface StationDirectoryPanelProps {
  brands: Brand[];
  onClose: () => void;
}

export function StationDirectoryPanel({ brands, onClose }: StationDirectoryPanelProps) {
  const reducedMotion = useReducedMotion();
  const stations = buildStationDirectory(brands);
  const [activeIndex, setActiveIndex] = useState(0);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);

  const activePlatform = stations[activeIndex] ?? stations[0]!;

  const focusCard = useCallback((index: number) => {
    const clamped = Math.max(0, Math.min(index, stations.length - 1));
    setActiveIndex(clamped);
    cardRefs.current[clamped]?.focus();
  }, [stations.length]);

  const handleKeyNavigate = useCallback(
    (fromIndex: number, direction: 'left' | 'right' | 'up' | 'down') => {
      let next = fromIndex;
      switch (direction) {
        case 'left':
          next = fromIndex - 1;
          break;
        case 'right':
          next = fromIndex + 1;
          break;
        case 'up':
          next = fromIndex - GRID_COLUMNS;
          break;
        case 'down':
          next = fromIndex + GRID_COLUMNS;
          break;
      }
      focusCard(next);
    },
    [focusCard],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (cardRefs.current[0]) {
      cardRefs.current[0].focus();
    }
  }, []);

  return (
    <motion.div
      initial={reducedMotion ? false : megaMenuPanelMotion.initial}
      animate={megaMenuPanelMotion.animate}
      exit={megaMenuPanelMotion.exit}
      className={cn(
        'relative overflow-hidden rounded-friendly border border-border/40 bg-surface-snow/95 shadow-floating backdrop-blur-md',
        'bg-[linear-gradient(180deg,hsl(var(--surface-snow))_0%,hsl(var(--surface-cloud))_100%)]',
      )}
      role="dialog"
      aria-label="Station directory"
    >
      <div
        className="pointer-events-none absolute inset-0 opacity-[0.02]"
        aria-hidden
        style={{
          backgroundImage:
            'repeating-linear-gradient(0deg, hsl(var(--surface-ink)) 0, hsl(var(--surface-ink)) 1px, transparent 1px, transparent 40px)',
        }}
      />

      <div className="relative grid gap-10 p-10 xl:grid-cols-[1fr_340px] xl:p-12">
        <div>
          <header className="mb-8">
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-joy-600">Station Directory</p>
            <h2 className="mt-1 font-display text-2xl font-bold text-surface-ink">Choose your platform</h2>
            <p className="mt-1 text-base text-surface-ink-muted">Every journey begins at a different platform.</p>
          </header>

          <div
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
            role="listbox"
            aria-label="Station platforms"
            aria-activedescendant={activePlatform ? `platform-${activePlatform.id}` : undefined}
          >
            {stations.map((platform: StationPlatform, index) => (
              <div key={platform.id} id={`platform-${platform.id}`} role="option" aria-selected={index === activeIndex}>
                <PlatformCard
                  platform={platform}
                  isActive={index === activeIndex}
                  tabIndex={index === activeIndex ? 0 : -1}
                  onActivate={() => setActiveIndex(index)}
                  onKeyNavigate={(direction) => handleKeyNavigate(index, direction)}
                  cardRef={(el) => {
                    cardRefs.current[index] = el;
                  }}
                />
              </div>
            ))}
          </div>
        </div>

        <div className="hidden min-h-[420px] xl:block">
          <AnimatePresence mode="wait">
            <FeaturedJourneyPanel key={activePlatform.id} platform={activePlatform} />
          </AnimatePresence>
        </div>
      </div>
    </motion.div>
  );
}
