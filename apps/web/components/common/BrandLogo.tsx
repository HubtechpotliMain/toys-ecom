import { memo } from 'react';
import {
  BRAND_LOGO_ALT,
  BRAND_LOGO_DISPLAY,
  BRAND_LOGO_PATHS,
  brandLogoDimensions,
} from '@/lib/brand-logo';
import { cn } from '@/lib/utils';

export interface BrandLogoProps {
  size?: 'desktop' | 'mobile';
  className?: string;
  priority?: boolean;
  /** Custom display height (px) — keeps aspect ratio for width/height attrs */
  height?: number;
}

export const BrandLogo = memo(function BrandLogo({
  size = 'desktop',
  className,
  priority = false,
  height,
}: BrandLogoProps) {
  const dims = height ? brandLogoDimensions(height) : BRAND_LOGO_DISPLAY[size];

  return (
    <picture className="inline-block leading-none">
      <source srcSet={BRAND_LOGO_PATHS.avif} type="image/avif" />
      <source srcSet={BRAND_LOGO_PATHS.webp} type="image/webp" />
      <img
        src={BRAND_LOGO_PATHS.png}
        alt={BRAND_LOGO_ALT}
        width={dims.width}
        height={dims.height}
        fetchPriority={priority ? 'high' : 'auto'}
        loading="eager"
        decoding={priority ? 'sync' : 'async'}
        className={cn(
          'block w-auto max-w-none object-contain',
          !height && size === 'desktop' && 'h-[50px]',
          !height && size === 'mobile' && 'h-[42px]',
          'transition-transform duration-swift ease-[cubic-bezier(0,0,0.2,1)]',
          'group-hover/logo:-translate-y-px',
          className,
        )}
        style={height ? { height: `${height}px` } : undefined}
      />
    </picture>
  );
});
