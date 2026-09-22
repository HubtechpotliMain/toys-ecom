'use client';

import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Compass } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { featuredPanelMotion } from '@/components/layout/mega-menu/MegaMenuMotion';
import type { StationPlatform } from '@/lib/mega-menu-stations';
import { cn } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface FeaturedJourneyPanelProps {
  platform: StationPlatform;
}

export function FeaturedJourneyPanel({ platform }: FeaturedJourneyPanelProps) {
  const reducedMotion = useReducedMotion();
  const { featured } = platform;

  return (
    <motion.aside
      key={platform.id}
      initial={reducedMotion ? false : featuredPanelMotion.initial}
      animate={featuredPanelMotion.animate}
      exit={featuredPanelMotion.exit}
      className="flex h-full flex-col overflow-hidden rounded-friendly border border-border/30 bg-surface-snow"
      aria-label="Featured journey"
    >
      <div className="relative aspect-[4/3] w-full overflow-hidden">
        {featured.imageUrl ? (
          <Image
            src={featured.imageUrl}
            alt=""
            fill
            className="object-cover"
            sizes="(max-width: 1400px) 35vw"
            loading="lazy"
            unoptimized={!isOptimizableImageHost(featured.imageUrl)}
          />
        ) : (
          <div
            className="absolute inset-0"
            style={{ background: featured.gradient }}
            aria-hidden
          >
            <div
              className="absolute inset-0 opacity-[0.02]"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(90deg, hsl(var(--surface-ink)) 0, hsl(var(--surface-ink)) 1px, transparent 1px, transparent 48px)',
              }}
            />
            <div className="flex h-full items-center justify-center">
              <Compass className="h-16 w-16 text-joy-600/20" strokeWidth={1} aria-hidden />
            </div>
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-surface-ink/40 to-transparent p-4 pt-12">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/80">Featured Journey</p>
        </div>
      </div>

      <div className="flex flex-1 flex-col p-6">
        <h3 className="font-display text-xl font-bold tracking-tight text-surface-ink">{featured.title}</h3>
        <p className="mt-2 flex-1 text-base leading-relaxed text-surface-ink-muted">{featured.description}</p>
        <Button
          asChild
          className={cn(
            'mt-6 w-full bg-spark-500 text-surface-ink hover:bg-spark-600',
            'transition-transform duration-swift hover:-translate-y-0.5',
          )}
        >
          <Link href={featured.href}>
            {featured.buttonLabel}
            <ArrowRight className="ml-1 h-4 w-4" aria-hidden />
          </Link>
        </Button>
      </div>
    </motion.aside>
  );
}
