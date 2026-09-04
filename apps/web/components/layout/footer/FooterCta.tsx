'use client';

import Link from 'next/link';
import { FOOTER_COLORS } from './footer-data';
import { TrainWatermark } from './FooterDecor';
import { useSiteChrome } from './SiteChromeContext';

export function FooterCta() {
  const chrome = useSiteChrome();

  return (
    <section
      className="relative overflow-hidden px-4 py-14 md:py-16"
      style={{ backgroundColor: FOOTER_COLORS.ctaBg }}
    >
      <TrainWatermark className="pointer-events-none absolute -right-8 bottom-0 h-28 w-auto md:right-8 md:h-36" />
      <div className="container relative z-[1] mx-auto max-w-4xl text-center">
        <p
          className="font-display text-3xl font-bold tracking-tight md:text-5xl"
          style={{ color: FOOTER_COLORS.ink }}
        >
          {chrome.ctaTitle}
        </p>
        <p className="mx-auto mt-3 max-w-xl text-base md:text-lg" style={{ color: FOOTER_COLORS.muted }}>
          {chrome.ctaSubtitle}
        </p>
        {/* Hover and press are CSS states; framer-motion was in the shared
            layout chunk of every route for this. */}
        <div className="mt-8 inline-block transition-transform duration-swift ease-delight hover:scale-[1.04] active:scale-[0.98] motion-reduce:transform-none">
          <Link
            href={chrome.ctaButtonHref}
            className="inline-flex rounded-full px-8 py-3.5 text-sm font-semibold tracking-wide transition-colors"
            style={{
              backgroundColor: FOOTER_COLORS.ink,
              color: FOOTER_COLORS.white,
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#161f2e';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = FOOTER_COLORS.ink;
            }}
          >
            {chrome.ctaButtonLabel}
          </Link>
        </div>
      </div>
    </section>
  );
}
