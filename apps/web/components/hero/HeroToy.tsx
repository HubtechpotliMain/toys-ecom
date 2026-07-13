'use client';

import { memo, useEffect, useState, type CSSProperties } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, useReducedMotion, AnimatePresence } from 'framer-motion';
import type { HeroToyConfig } from '@/components/hero/hero-toys';
import {
  HERO_TOY_ENTER,
  HERO_TOY_HOVER,
  HERO_TOY_IDLE,
  HERO_TOY_MOTION,
} from '@/components/hero/hero-toy.motion';
import { cn } from '@/lib/utils';
import styles from '@/components/hero/hero-toy.module.css';
import layout from '@/components/hero/hero-toy-layout.module.css';

interface HeroToyProps {
  toy: HeroToyConfig;
  enter: boolean;
  staggerIndex: number;
  idleActive: boolean;
  onIdleComplete: () => void;
}

export const HeroToy = memo(function HeroToy({
  toy,
  enter,
  staggerIndex,
  idleActive,
  onIdleComplete,
}: HeroToyProps) {
  const reducedMotion = useReducedMotion() === true;
  const [hovered, setHovered] = useState(false);
  const [shine, setShine] = useState(false);
  const type = toy.animationType;
  const enterVariant = HERO_TOY_ENTER[type];
  const hoverVariant = HERO_TOY_HOVER[type];
  const idle = HERO_TOY_IDLE[type];

  useEffect(() => {
    if (!idleActive || reducedMotion || type !== 'train') return;
    setShine(true);
    const t = window.setTimeout(() => setShine(false), 900);
    return () => window.clearTimeout(t);
  }, [idleActive, reducedMotion, type]);

  const delay = staggerIndex * HERO_TOY_MOTION.enterStagger;
  const wMobile = Math.round(toy.width.mobile * toy.mobileScale);
  const wTablet = Math.round(toy.width.tablet * toy.desktopScale);
  const wDesktop = Math.round(toy.width.desktop * toy.desktopScale);

  const positionStyle = {
    zIndex: toy.position.desktop.z ?? toy.order,
    '--toy-left-mobile': toy.position.mobile.left,
    '--toy-bottom-mobile': toy.position.mobile.bottom,
    '--toy-left-tablet': toy.position.tablet.left,
    '--toy-bottom-tablet': toy.position.tablet.bottom,
    '--toy-left-desktop': toy.position.desktop.left,
    '--toy-bottom-desktop': toy.position.desktop.bottom,
    '--toy-w-mobile': `${wMobile}px`,
    '--toy-w-tablet': `${wTablet}px`,
    '--toy-w-desktop': `${wDesktop}px`,
  } as CSSProperties;

  return (
    <div
      role="listitem"
      className={cn(
        'pointer-events-auto absolute',
        'left-[var(--toy-left-mobile)] bottom-[var(--toy-bottom-mobile)]',
        'md:left-[var(--toy-left-tablet)] md:bottom-[var(--toy-bottom-tablet)]',
        'lg:left-[var(--toy-left-desktop)] lg:bottom-[var(--toy-bottom-desktop)]',
        !toy.mobileVisible && 'hidden md:block',
      )}
      style={positionStyle}
    >
      {/* Entrance */}
      <motion.div
        initial={reducedMotion ? false : enterVariant.initial}
        animate={enter || reducedMotion ? enterVariant.animate : enterVariant.initial}
        transition={
          reducedMotion
            ? { duration: 0 }
            : {
                duration: HERO_TOY_MOTION.enterDuration,
                delay: enter ? delay : 0,
                ease: HERO_TOY_MOTION.easeOut,
              }
        }
      >
        {/* Idle personality pulse */}
        <motion.div
          animate={idleActive && !reducedMotion && !hovered ? idle.keyframes : {}}
          transition={
            idleActive && !reducedMotion
              ? { duration: idle.duration, ease: HERO_TOY_MOTION.easeOut }
              : { duration: 0 }
          }
          onAnimationComplete={() => {
            if (idleActive) onIdleComplete();
          }}
        >
          {/* Hover personality */}
          <motion.div
            className={cn('relative', layout.toyInner)}
            initial="rest"
            whileHover={reducedMotion ? undefined : 'hover'}
            variants={
              reducedMotion
                ? undefined
                : {
                    rest: hoverVariant.rest,
                    hover: hoverVariant.hover,
                  }
            }
            transition={{
              duration: HERO_TOY_MOTION.hoverDuration,
              ease: HERO_TOY_MOTION.easeOut,
            }}
            onHoverStart={() => {
              setHovered(true);
              if (type === 'train' && !reducedMotion) {
                setShine(true);
                window.setTimeout(() => setShine(false), 900);
              }
            }}
            onHoverEnd={() => setHovered(false)}
          >
            <Link
              href={toy.href}
              aria-label={`${toy.title} — ${toy.category}. Explore collection`}
              className={cn(
                'group relative block cursor-pointer rounded-md outline-none',
                'focus-visible:ring-2 focus-visible:ring-joy-500 focus-visible:ring-offset-2 focus-visible:ring-offset-transparent',
              )}
            >
              <span className="relative block aspect-square w-full">
                <Image
                  src={toy.image}
                  alt={toy.title}
                  fill
                  sizes="(max-width: 768px) 112px, (max-width: 1024px) 140px, 168px"
                  className="object-contain drop-shadow-[0_8px_16px_rgba(26,26,26,0.18)]"
                  priority={toy.order <= 4}
                />

                {type === 'robot' && (
                  <span
                    className={cn(styles.glow, (hovered || idleActive) && styles.glowActive)}
                    aria-hidden
                  />
                )}
                {type === 'train' && (
                  <span
                    className={cn(styles.shine, shine && styles.shineActive)}
                    aria-hidden
                  />
                )}
              </span>

              <AnimatePresence>
                {hovered && (
                  <motion.span
                    className={cn(styles.tooltip, 'hidden md:flex')}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: 4 }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                    role="tooltip"
                  >
                    <span className={styles.tooltipCategory}>{toy.category}</span>
                    <span className={styles.tooltipCta}>Explore →</span>
                  </motion.span>
                )}
              </AnimatePresence>
            </Link>
          </motion.div>
        </motion.div>
      </motion.div>
    </div>
  );
});
