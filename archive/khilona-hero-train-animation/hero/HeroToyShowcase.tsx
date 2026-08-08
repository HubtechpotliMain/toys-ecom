'use client';

import { memo, useCallback, useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { HeroLayerShell } from '@/components/hero/HeroLayers/HeroLayerShell';
import { HERO_LAYER_Z_INDEX } from '@/components/hero/hero-layer-z';
import { useHeroTimeline } from '@/components/hero/hooks/useHeroTimeline';
import { HeroToy } from '@/components/hero/HeroToy';
import { getHeroToys } from '@/components/hero/hero-toys';
import { HERO_TOY_MOTION } from '@/components/hero/hero-toy.motion';
import layout from '@/components/hero/hero-toy-layout.module.css';

function randomIdleDelay() {
  const { idleMinMs, idleMaxMs } = HERO_TOY_MOTION;
  return idleMinMs + Math.floor(Math.random() * (idleMaxMs - idleMinMs));
}

/**
 * World of Toys — 4 on mobile (CSS hide), all 8 from md up.
 * Parked at 2% from the hero bottom.
 */
export const HeroToyShowcase = memo(function HeroToyShowcase() {
  const timeline = useHeroTimeline();
  const reducedMotion = useReducedMotion() === true || timeline.reducedMotion;
  const toys = useMemo(
    () => [...getHeroToys()].sort((a, b) => a.order - b.order),
    [],
  );

  const [enter, setEnter] = useState(false);
  const [settled, setSettled] = useState(false);
  const [idleId, setIdleId] = useState<string | null>(null);

  useEffect(() => {
    if (!timeline.showToys) return;
    setEnter(true);

    if (reducedMotion) {
      setSettled(true);
      return;
    }

    const settleAt =
      HERO_TOY_MOTION.enterDuration * 1000 +
      (toys.length - 1) * HERO_TOY_MOTION.enterStagger * 1000 +
      200;

    const t = window.setTimeout(() => setSettled(true), settleAt);
    return () => window.clearTimeout(t);
  }, [timeline.showToys, reducedMotion, toys.length]);

  useEffect(() => {
    if (!settled || reducedMotion) return;
    if (idleId !== null) return;

    const pool =
      window.matchMedia('(max-width: 767px)').matches
        ? toys.filter((t) => t.mobileVisible)
        : toys;

    const timeout = window.setTimeout(() => {
      if (pool.length === 0) return;
      const pick = pool[Math.floor(Math.random() * pool.length)]!;
      setIdleId(pick.id);
    }, randomIdleDelay());

    return () => window.clearTimeout(timeout);
  }, [settled, reducedMotion, toys, idleId]);

  const handleIdleComplete = useCallback(() => {
    setIdleId(null);
  }, []);

  if (!timeline.isReady || !timeline.showToys) return null;

  return (
    <HeroLayerShell
      zIndex={HERO_LAYER_Z_INDEX.toyShowcase}
      layer="toyShowcase"
      decorative={false}
      className="pointer-events-none"
    >
      <div className={layout.row} aria-label="World of Toys on the platform" role="list">
        {toys.map((toy, index) => (
          <HeroToy
            key={toy.id}
            toy={toy}
            enter={enter}
            staggerIndex={index}
            idleActive={idleId === toy.id}
            onIdleComplete={handleIdleComplete}
          />
        ))}
      </div>
    </HeroLayerShell>
  );
});
