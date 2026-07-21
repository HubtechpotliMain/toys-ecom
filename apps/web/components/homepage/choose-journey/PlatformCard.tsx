import { memo } from 'react';
import Image from 'next/image';
import Link from 'next/link';

import type { PlatformCardProps } from './types';

/**
 * A complete production platform artwork that behaves as one clickable card.
 */
export const PlatformCard = memo(function PlatformCard({
  platform,
}: PlatformCardProps) {
  return (
    <li className="min-w-0 list-none">
      <Link
        href={platform.href}
        aria-label={`Explore ${platform.title}`}
        className={[
          'relative block aspect-[2/3] w-full origin-center',
          'cursor-pointer transform-gpu will-change-transform',
          'transition-[transform,filter] duration-300 ease-out',
          'lg:scale-[1.12] xl:scale-[1.16]',
          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-600 focus-visible:ring-offset-4',
          'motion-safe:hover:-translate-y-2 motion-safe:hover:scale-[1.02] lg:motion-safe:hover:scale-[1.14] xl:motion-safe:hover:scale-[1.18]',
          'hover:drop-shadow-[0_18px_22px_rgba(150,95,25,0.28)]',
        ].join(' ')}
      >
        <Image
          src={platform.image}
          alt={platform.alt}
          width={1024}
          height={1536}
          quality={100}
          loading="lazy"
          className="h-full w-full object-contain"
          sizes="(min-width: 1280px) 24vw, (min-width: 1024px) 26vw, (min-width: 768px) 45vw, calc(100vw - 2rem)"
        />
      </Link>
    </li>
  );
});
