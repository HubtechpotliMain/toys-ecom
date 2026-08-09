import { memo } from 'react';
import styles from '@/components/hero/HeroLayers/hero-train-contact-haze.module.css';

/** Subtle platform haze softening the train's wheel line (Task 4.2.1) */
export const HeroTrainContactHaze = memo(function HeroTrainContactHaze() {
  return <div className={styles.contactHaze} data-hero-train-contact-haze aria-hidden="true" />;
});
