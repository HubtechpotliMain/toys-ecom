import { memo } from 'react';
import Image from 'next/image';

import type { PlatformCardProps } from './types';
import { BoardJourneyButton } from './BoardJourneyButton';

const PLATFORM_FRAME = {
  webp: '/Platform%20Frame/Platform%20Frame%20webp.webp',
  png: '/Platform%20Frame/Platform%20Frame%20png.png',
} as const;

/**
 * Reusable railway platform card.
 *
 * The frame remains a decorative base layer. All editable content is rendered
 * as accessible React markup above it so assets and destinations can later be
 * supplied by the CMS without rebuilding the artwork.
 */
export const PlatformCard = memo(function PlatformCard({
  platform,
}: PlatformCardProps) {
  const ariaLabel = `Platform ${platform.platformNumber}: ${platform.title}`;

  return (
    <li className="min-w-0 list-none" aria-label={ariaLabel}>
      <article className="relative mx-auto aspect-[2/3] w-full max-w-[22rem]">
        <picture
          className="absolute inset-0 block scale-[1.16]"
          aria-hidden="true"
        >
          <source srcSet={PLATFORM_FRAME.webp} type="image/webp" />
          <Image
            src={PLATFORM_FRAME.png}
            alt=""
            fill
            unoptimized
            className="object-contain"
            sizes="(min-width: 1280px) 280px, (min-width: 1024px) 22vw, (min-width: 768px) 42vw, 90vw"
          />
        </picture>

        <div className="absolute inset-x-[21%] bottom-[10%] top-[16%] flex flex-col items-center text-center">
          <div className="relative z-10 h-6 w-full shrink-0" aria-hidden="true">
            <picture className="absolute left-1/2 top-0 block w-[80%] max-w-[145px] -translate-x-1/2 -translate-y-[68%] md:w-[76%] lg:w-[92%] lg:max-w-[165px]">
              <source srcSet={platform.badgeImage.webp} type="image/webp" />
              <Image
                src={platform.badgeImage.png}
                alt=""
                width={800}
                height={800}
                unoptimized
                loading="lazy"
                className="h-auto w-full object-contain"
                sizes="(min-width: 1024px) 165px, 145px"
              />
            </picture>
          </div>

          <div
            className="relative z-20 mt-[6%] flex aspect-square w-[54%] shrink-0 items-center justify-center border border-dashed border-joy-700/25 bg-white/10 px-2 text-[10px] font-medium text-joy-900/50"
            aria-label="Toy image placeholder"
          >
            Toy Image
          </div>

          <p className="mt-[5%] text-[9px] font-bold uppercase tracking-[0.18em] text-joy-800/60">
            Platform {platform.platformNumber}
          </p>

          <h3 className="mt-[3%] font-display text-[clamp(0.9rem,1.45vw,1.25rem)] font-bold leading-tight tracking-[-0.018em] text-surface-ink">
            {platform.title}
          </h3>

          <p className="mt-[4%] line-clamp-2 text-[clamp(0.65rem,0.9vw,0.8125rem)] leading-relaxed text-surface-ink-muted">
            {platform.description}
          </p>

          <div className="mt-auto w-full pb-[2%]">
            <BoardJourneyButton
              href={platform.href}
              label={platform.buttonText}
              ariaLabel={`${platform.buttonText} to ${platform.title}`}
            />
          </div>
        </div>
      </article>
    </li>
  );
});
