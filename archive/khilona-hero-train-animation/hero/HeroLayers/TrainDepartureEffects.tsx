'use client';

import { memo } from 'react';
import { motion, type MotionValue, useTransform, useReducedMotion } from 'framer-motion';
import { HERO_TRAIN } from '@/components/hero/HeroLayers/hero-train.constants';
import styles from '@/components/hero/HeroLayers/hero-train-layer.module.css';

interface TrainDepartureEffectsProps {
  departureProgress: MotionValue<number>;
  hasStartedDeparting: boolean;
}

export const TrainDepartureEffects = memo(function TrainDepartureEffects({
  departureProgress,
  hasStartedDeparting,
}: TrainDepartureEffectsProps) {
  const reducedMotion = useReducedMotion();
  const start = HERO_TRAIN.departureStartPx;
  const end = start + HERO_TRAIN.departureDistancePx;

  const brakeLightOpacity = useTransform(
    departureProgress,
    [0, start, start + 40, start + 160, start + 220],
    [0, 0, 1, 0, 0],
  );

  const dustOpacity = useTransform(
    departureProgress,
    [0, start + 80, start + 320, end - 200, end],
    [0, 0, 0.65, 0.65, 0],
  );

  const dustScale = useTransform(departureProgress, [start + 80, end], [0.92, 1.12]);

  if (reducedMotion || !hasStartedDeparting) return null;

  return (
    <>
      <motion.div
        className={styles.departureBrakeLight}
        style={{ opacity: brakeLightOpacity }}
        aria-hidden="true"
      />
      <motion.div
        className={styles.departureDust}
        style={{ opacity: dustOpacity, scale: dustScale }}
        aria-hidden="true"
      />
    </>
  );
});
