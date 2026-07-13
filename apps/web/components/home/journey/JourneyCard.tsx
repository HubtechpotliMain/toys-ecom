import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import type { JourneyPlatform } from '@/components/home/journey/journey-data';
import { JOURNEY_CARD_MOTION } from '@/components/home/journey/journey-card.motion';
import { cn } from '@/lib/utils';
import styles from '@/components/home/journey/journey-card.module.css';

interface JourneyCardProps {
  platform: JourneyPlatform;
}

export function JourneyCard({ platform }: JourneyCardProps) {
  const label = `Platform ${platform.number}`;
  const ariaLabel = `${label}: ${platform.title}. ${platform.signal}. ${platform.ctaLabel}`;

  const motionStyle = {
    '--journey-lift': `${JOURNEY_CARD_MOTION.liftY}px`,
    '--journey-scale': JOURNEY_CARD_MOTION.scale,
    '--journey-press': JOURNEY_CARD_MOTION.pressScale,
    '--journey-arrow': `${JOURNEY_CARD_MOTION.arrowSlideX}px`,
    '--journey-duration': `${JOURNEY_CARD_MOTION.durationMs}ms`,
    '--journey-press-duration': `${JOURNEY_CARD_MOTION.pressDurationMs}ms`,
  } as CSSProperties;

  return (
    <Link
      href={platform.href}
      aria-label={ariaLabel}
      className={cn(
        styles.card,
        'group flex h-full flex-col rounded-friendly border border-border/50 bg-surface-snow',
        'p-7 shadow-soft sm:p-8',
      )}
      style={motionStyle}
    >
      <span
        className={cn(
          styles.label,
          'text-[11px] font-semibold uppercase tracking-[0.22em] text-surface-ink-muted',
        )}
      >
        Platform {platform.number}
      </span>

      <h3
        className={cn(
          styles.title,
          'mt-5 font-display text-[1.375rem] font-bold leading-tight tracking-tight text-surface-ink sm:text-[1.5rem]',
        )}
      >
        {platform.title}
      </h3>

      <p
        className={cn(
          styles.description,
          'mt-3 text-body-md leading-relaxed text-surface-ink-muted',
        )}
      >
        {platform.description}
      </p>

      <p className="mt-6 text-[11px] font-semibold uppercase tracking-[0.18em] text-joy-700/80">
        {platform.signal}
      </p>

      <span
        className={cn(
          styles.cta,
          'mt-auto inline-flex items-center gap-2 pt-5 text-sm font-semibold text-joy-700',
        )}
      >
        {platform.ctaLabel}
        <ArrowRight className={cn(styles.arrow, 'h-4 w-4')} aria-hidden />
      </span>
    </Link>
  );
}
