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
 * Peek carousel: active center card, neighbors partially visible.
 * Infinite loop via triplicated track · drag/swipe · spring snap · transform/opacity only.
 */
export function AdventureMobileCarousel({
  campaigns,
  autoplay = true,
}: AdventureMobileCarouselProps) {
  const count = campaigns.length;
  const reducedMotion = useReducedMotion() === true;
  const viewportRef = useRef<HTMLDivElement>(null);
  const [slideWidth, setSlideWidth] = useState(280);
  /** Physical index into triplicated track */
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
    const w = Math.min(vp.clientWidth * 0.82, 340);
    setSlideWidth(w);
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
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-center on measure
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
    const threshold = stride * 0.18;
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
    } else if (e.key === 'Home') {
      e.preventDefault();
      void snapToPhysical(looping ? count : 0);
    } else if (e.key === 'End') {
      e.preventDefault();
      void snapToPhysical(looping ? count * 2 - 1 : count - 1);
    }
  };

  if (count === 0) return null;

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
              ? { left: offsetFor(count * 3 - 1) - 48, right: offsetFor(0) + 48 }
              : undefined
          }
          dragElastic={0.12}
          onDragStart={() => {
            setDragging(true);
            setPaused(true);
          }}
          onDragEnd={onDragEnd}
        >
          {track.map((campaign, i) => {
            const active = i === physical;
            const key = `${campaign.id}-${i}`;
            return (
              <div
                key={key}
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
                    sizes="78vw"
                  />
                </div>
              </div>
            );
          })}
        </motion.div>
      </div>

      {looping ? (
        <div className={styles.carouselNav}>
          <button
            type="button"
            className={styles.carouselBtn}
            aria-label="Previous adventure"
            onClick={() => go(-1)}
          >
            Prev
          </button>
          {campaigns.map((c, i) => (
            <button
              key={c.id}
              type="button"
              className={styles.carouselDot}
              aria-label={`Go to adventure ${i + 1}`}
              aria-current={i === logical ? 'true' : undefined}
              onClick={() => void snapToPhysical(count + i)}
            >
              <span />
            </button>
          ))}
          <button
            type="button"
            className={styles.carouselBtn}
            aria-label="Next adventure"
            onClick={() => go(1)}
          >
            Next
          </button>
        </div>
      ) : null}
    </div>
  );
}
