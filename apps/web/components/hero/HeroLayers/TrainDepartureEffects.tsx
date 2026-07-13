'use client';

import { memo } from 'react';
import { motion, type MotionValue, useTransform, useReducedMotion } from 'framer-motion';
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

  // Brake light: fades in quickly when scroll starts (10px - 50px), then fades out (50px - 150px)
  const brakeLightOpacity = useTransform(
    departureProgress,
    [0, 10, 50, 150, 200],
    [0, 0, 1, 0, 0]
  );

  // Dust effect: fades in as train accelerates (100px - 250px), fades out as it exits (350px - 500px)
  const dustOpacity = useTransform(
    departureProgress,
    [0, 100, 250, 350, 500],
    [0, 0, 0.8, 0.8, 0]
  );
  
  // Slightly scale up the dust as the train moves
  const dustScale = useTransform(
    departureProgress,
    [100, 500],
    [0.9, 1.2]
  );

  // If reduced motion is enabled, simply disable the visual effects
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
