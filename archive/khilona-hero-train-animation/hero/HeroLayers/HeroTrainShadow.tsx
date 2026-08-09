import { memo } from 'react';
import styles from '@/components/hero/HeroLayers/hero-train-shadow.module.css';

/** Soft ground shadow beneath the express — moves with the train stack (Task 4.2.1) */
export const HeroTrainShadow = memo(function HeroTrainShadow() {
  return <div className={styles.shadow} data-hero-train-shadow aria-hidden="true" />;
});
