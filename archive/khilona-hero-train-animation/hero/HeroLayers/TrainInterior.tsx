'use client';

import { memo } from 'react';
import styles from '@/components/hero/HeroLayers/train-interior.module.css';
import { cn } from '@/lib/utils';

type TrainInteriorProps = {
  doorOpen: boolean;
};

/**
 * TrainInterior
 * 
 * Cinematic lighting and silhouette enhancement for the open train door.
 * Mounts directly over the train image, revealing the luxury cabin interior
 * when the door state transitions to open.
 */
export const TrainInterior = memo(function TrainInterior({ doorOpen }: TrainInteriorProps) {
  return (
    <div 
      className={cn(styles.container, doorOpen && styles.doorOpen)} 
      aria-hidden="true"
    >
      {/* Soft light washing onto the platform floor */}
      <div className={styles.lightSpill} />

      {/* The actual doorway bounding box */}
      <div className={styles.doorway}>
        {/* Warm ambient interior glow */}
        <div className={styles.cabinGlow} />

        {/* Seat backrest silhouettes */}
        <div className={styles.seats} />

        {/* Subtle breathing LED ceiling array */}
        <div className={styles.ledArray}>
          <div className={styles.ledLight} />
          <div className={styles.ledLight} />
        </div>
      </div>
    </div>
  );
});
