import { memo } from 'react';
import Link from 'next/link';

import type { BoardJourneyButtonProps } from './types';

/**
 * Reusable text CTA for platform frames.
 * Intentionally static in this milestone; interaction styling comes later.
 */
export const BoardJourneyButton = memo(function BoardJourneyButton({
  href,
  label = 'Board Journey',
  ariaLabel,
}: BoardJourneyButtonProps) {
  return (
    <Link
      href={href}
      aria-label={ariaLabel}
      className="inline-flex min-h-7 items-center justify-center border border-joy-800/35 bg-[#6f431f] px-3 py-1 text-[9px] font-semibold uppercase tracking-[0.1em] text-[#fff8e9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-600 focus-visible:ring-offset-2"
    >
      {label}
      <span className="ml-1.5" aria-hidden="true">
        →
      </span>
    </Link>
  );
});
