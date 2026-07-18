'use client';

import { memo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useHasMounted } from '@/components/hero/hooks/useHasMounted';
import { useHeroTimeline } from '@/components/hero/hooks/useHeroTimeline';
import { cn } from '@/lib/utils';

/** Warm ivory — kept for shared hero typography consumers */
export const HERO_IVORY = '#FFF8EE';

function ScrollIndicator({ visible, reducedMotion }: { visible: boolean; reducedMotion: boolean }) {
  return (
    <div
      className={cn(
        'pointer-events-none absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] left-1/2 -translate-x-1/2',
        'flex flex-col items-center gap-1.5',
      )}
      data-hero-scroll-indicator
      data-hero-scroll-visible={visible ? 'true' : 'false'}
      aria-hidden="true"
    >
      <motion.div
        initial={false}
        animate={visible ? { opacity: 0.7 } : { opacity: 0 }}
        transition={reducedMotion ? { duration: 0 } : { duration: 0.45, ease: 'easeOut' }}
      >
        <motion.div
          className="flex h-9 w-5 items-start justify-center rounded-full border border-white/45 pt-1.5"
          animate={
            visible && !reducedMotion
              ? { y: [0, 4, 0] }
              : { y: 0 }
          }
          transition={
            visible && !reducedMotion
              ? { duration: 2.4, repeat: Infinity, ease: 'easeInOut' }
              : { duration: 0 }
          }
        >
          <span className="h-1.5 w-1 rounded-full bg-white/80" />
        </motion.div>
      </motion.div>
    </div>
  );
}

/**
 * Hero content — accessibility heading + scroll cue only.
 * Brand typography and taglines are intentionally omitted for a clean station plate.
 */
export const HeroContent = memo(function HeroContent() {
  const mounted = useHasMounted();
  const timeline = useHeroTimeline();
  const reducedMotion = useReducedMotion() === true || timeline.reducedMotion;

  return (
    <HeroLayerShell
      zIndex={HERO_LAYER_Z_INDEX.content}
      layer="content"
      decorative={false}
      className="pointer-events-none"
    >
      <div className="pointer-events-none absolute inset-0">
        <h1 id="arrival-hero-heading" className="sr-only">
          Khilona Junction
        </h1>

        {mounted ? (
          <ScrollIndicator visible={timeline.showScroll} reducedMotion={reducedMotion} />
        ) : null}
      </div>
    </HeroLayerShell>
  );
});
