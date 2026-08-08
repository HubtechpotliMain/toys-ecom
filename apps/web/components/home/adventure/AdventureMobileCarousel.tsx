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
  useTransform,
  type MotionValue,
  type PanInfo,
} from 'framer-motion';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AdventureCampaignCard } from '@repo/types';
import { AdventurePosterCard } from '@/components/home/adventure/AdventurePosterCard';
import { ADVENTURE_MOTION } from '@/components/home/adventure/adventure-utils';
import { cn } from '@/lib/utils';
import styles from '@/components/home/adventure/adventure.module.css';

const AUTOPLAY_MS = 5500;
const GAP_PX = 26;
const ACTIVE_FRACTION = 0.76; // ~12% of each neighbor stays visible

interface AdventureMobileCarouselProps {
  campaigns: AdventureCampaignCard[];
  autoplay?: boolean;
}

interface CarouselSlideItemProps {
  campaign: AdventureCampaignCard;
  x: MotionValue<number>;
  offset: number;
  stride: number;
  width: number;
  active: boolean;
  priority: boolean;
  ariaHidden: boolean;
}

/**
 * Scale/opacity/lift are driven continuously off the shared drag position
 * (`x`), so the active card grows frame-by-frame while dragging instead of
 * only snapping to size once the drag ends.
 */
function CarouselSlideItem({
  campaign,
  x,
  offset,
  stride,
  width,
  active,
  priority,
  ariaHidden,
}: CarouselSlideItemProps) {
  const range = [offset - stride, offset, offset + stride];
  const scale = useTransform(x, range, [0.9, 1, 0.9], { clamp: true });
  const opacity = useTransform(x, range, [0.72, 1, 0.72], { clamp: true });
  const y = useTransform(x, range, [3, -3, 3], { clamp: true });

  return (
    <motion.div
      className={cn(styles.carouselSlide, active && styles.carouselSlideActive)}
      style={{ width, scale, opacity, y }}
      aria-hidden={ariaHidden}
    >
      <div className={styles.carouselSlideInner}>
        <AdventurePosterCard
          campaign={campaign}
          preferImage="mobile"
          priority={priority}
          enableHover={false}
          sizes="80vw"
        />
      </div>
    </motion.div>
  );
}

/**
 * Peek carousel: active ~76% width so next/prev stay visible (~12% each side).
 * Infinite snap · continuous scale interpolation while dragging · fraction indicator.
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
  const [paused, setPaused] = useState(false);
  const [dragging, setDragging] = useState(false);
  const x = useMotionValue(0);
  const looping = count > 1;

  const track = looping ? [...campaigns, ...campaigns, ...campaigns] : campaigns;

  const measure = useCallback(() => {
    const vp = viewportRef.current;
    if (!vp) return;
    setSlideWidth(Math.max(220, Math.round(vp.clientWidth * ACTIVE_FRACTION)));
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

  const logical = normalizePhysical(physical).logical;
  const progressPct = count > 1 ? ((logical + 1) / count) * 100 : 100;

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
          {track.map((campaign, i) => (
            <CarouselSlideItem
              key={`${campaign.id}-${i}`}
              campaign={campaign}
              x={x}
              offset={offsetFor(i)}
              stride={stride}
              width={slideWidth}
              active={i === physical}
              priority={i === (looping ? count : 0)}
              ariaHidden={i !== physical}
            />
          ))}
        </motion.div>
      </div>

      {count > 1 ? (
        <div className={styles.progress}>
          <button
            type="button"
            className={styles.navBtn}
            aria-label="Previous campaign"
            onClick={() => go(-1)}
          >
            <ChevronLeft className={styles.navIcon} aria-hidden />
          </button>

          <span aria-hidden className={styles.progressCurrent}>
            {String(logical + 1).padStart(2, '0')}
          </span>
          <span aria-hidden className={styles.progressTrack}>
            <span className={styles.progressFill} style={{ width: `${progressPct}%` }} />
          </span>
          <span aria-hidden>{String(count).padStart(2, '0')}</span>

          <button
            type="button"
            className={styles.navBtn}
            aria-label="Next campaign"
            onClick={() => go(1)}
          >
            <ChevronRight className={styles.navIcon} aria-hidden />
          </button>
        </div>
      ) : null}
    </div>
  );
}
