'use client';

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import {
  animate,
  motion,
  useMotionValue,
  useReducedMotion,
  type PanInfo,
} from 'framer-motion';
import type { AdventureCampaignCard } from '@repo/types';
import { AdventurePosterCard } from '@/components/home/adventure/AdventurePosterCard';
import { ADVENTURE_MOTION } from '@/components/home/adventure/adventure-utils';
import { cn } from '@/lib/utils';
import styles from '@/components/home/adventure/adventure.module.css';

const AUTOPLAY_MS = 5500;
const GAP_PX = 12;

interface AdventureMobileCarouselProps {
  campaigns: AdventureCampaignCard[];
  autoplay?: boolean;
}

/**
 * Snitch-style peek: active ~80% width, ~10% previous/next visible.
 * Infinite snap · active scale 1.05 · no dots · quiet 01 / 05 index.
 */
export function AdventureMobileCarousel({
  campaigns,
  autoplay = true,
}: AdventureMobileCarouselProps) {
  const count = campaigns.length;
  const reducedMotion = useReducedMotion() === true;
  const viewportRef = useRef<HTMLDivElement>(null);
  const [slideWidth, setSlideWidth] = useState(300);
  const [physical, setPhysical] = useState(() => (count > 1 ? count : 0));
  const [logical, setLogical] = useState(0);
  const [paused, setPaused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const x = useMotionValue(0);
  const looping = count > 1;

  const track = looping ? [...campaigns, ...campaigns, ...campaigns] : campaigns;

  const measure = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    // 80% active → ~10% peek each side
    setSlideWidth(Math.max(220, Math.round(vp.clientWidth * 0.8)));
  }, []);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (viewportRef.current) ro.observe(viewportRef.current);
    return () => ro.disconnect();
  }, [measure]);

  const stride = slideWidth + GAP_PX;

  const offsetFor = useCallback(
    (i: number) => {
      const vp = viewportRef.current?.clientWidth ?? 0;
      const centerPad = Math.max(0, (vp - slideWidth) / 2);
      return centerPad - i * stride;
    },
    [slideWidth, stride],
  );

  const normalizePhysical = useCallback(
    (p: number) => {
      if (!looping) return { physical: p, logical: p };
      let next = p;
      if (next < count) next += count;
      if (next >= count * 2) next -= count;
      return { physical: next, logical: next % count };
    },
    [count, looping],
  );

  const snapToPhysical = useCallback(
    async (nextPhysical: number) => {
      const target = offsetFor(nextPhysical);
      if (reducedMotion) {
        x.set(target);
      } else {
        await animate(x, target, ADVENTURE_MOTION.spring);
      }
      const normalized = normalizePhysical(nextPhysical);
      if (normalized.physical !== nextPhysical) {
        x.set(offsetFor(normalized.physical));
      }
      setPhysical(normalized.physical);
      setLogical(normalized.logical);
    },
    [normalizePhysical, offsetFor, reducedMotion, x],
  );

  useEffect(() => {
    x.set(offsetFor(physical));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offsetFor]);

  const go = useCallback(
    (delta: number) => {
      void snapToPhysical(physical + delta);
    },
    [physical, snapToPhysical],
  );

  useEffect(() => {
    if (!autoplay || paused || dragging || reducedMotion || !looping) return;
    const id = window.setInterval(() => {
      void snapToPhysical(physical + 1);
    }, AUTOPLAY_MS);
    return () => window.clearInterval(id);
  }, [autoplay, paused, dragging, reducedMotion, looping, physical, snapToPhysical]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    setDragging(false);
    const threshold = stride * 0.14;
    const vx = info.velocity.x;
    let delta = 0;
    if (info.offset.x < -threshold || vx < -400) delta = 1;
    else if (info.offset.x > threshold || vx > 400) delta = -1;
    void snapToPhysical(physical + delta);
    window.setTimeout(() => setPaused(false), 800);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      go(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      go(-1);
    }
  };

  if (count === 0) return null;

  const indexLabel = `${String(logical + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}`;

  return (
    <div
      className={styles.mobileShell}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div
        ref={viewportRef}
        className={styles.carouselViewport}
        role="region"
        aria-roledescription="carousel"
        aria-label="Adventure campaigns"
        tabIndex={0}
        onKeyDown={onKeyDown}
      >
        <motion.div
          className={styles.carouselTrack}
          style={{ x, gap: GAP_PX }}
          drag={looping ? 'x' : false}
          dragConstraints={
            looping
              ? { left: offsetFor(count * 3 - 1) - 40, right: offsetFor(0) + 40 }
              : undefined
          }
          dragElastic={0.1}
          onDragStart={() => {
            setDragging(true);
            setPaused(true);
          }}
          onDragEnd={onDragEnd}
        >
          {track.map((campaign, i) => {
            const active = i === physical;
            return (
              <div
                key={`${campaign.id}-${i}`}
                className={cn(
                  styles.carouselSlide,
                  active ? styles.carouselSlideActive : styles.carouselSlideSide,
                )}
                style={{ width: slideWidth }}
                aria-hidden={!active}
              >
                <div className={styles.carouselSlideInner}>
                  <AdventurePosterCard
                    campaign={campaign}
                    preferImage="mobile"
                    priority={i === (looping ? count : 0)}
                    enableHover={false}
                    sizes="80vw"
                  />
                </div>
              </div>
            );
          })}
        </motion.div>
      </div>

      {looping ? (
        <p className={styles.carouselIndex} aria-live="polite">
          <span className={styles.carouselIndexCurrent}>{indexLabel.slice(0, 2)}</span>
          {indexLabel.slice(2)}
        </p>
      ) : null}
    </div>
  );
}
