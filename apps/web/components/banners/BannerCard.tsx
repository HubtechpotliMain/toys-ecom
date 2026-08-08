'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import type { BannerItemDto } from '@repo/types';
import { OptimizedImage } from '@/components/performance/OptimizedImage';
import { cn } from '@/lib/utils';

const ANIMATION_VARIANTS: Record<string, object> = {
  none: {},
  fade: { initial: { opacity: 0 }, animate: { opacity: 1 } },
  slide_left: { initial: { opacity: 0, x: 40 }, animate: { opacity: 1, x: 0 } },
  slide_right: { initial: { opacity: 0, x: -40 }, animate: { opacity: 1, x: 0 } },
  zoom: { initial: { opacity: 0, scale: 1.08 }, animate: { opacity: 1, scale: 1 } },
  scale: { initial: { opacity: 0, scale: 0.92 }, animate: { opacity: 1, scale: 1 } },
  rotate: { initial: { opacity: 0, rotate: -2 }, animate: { opacity: 1, rotate: 0 } },
  parallax: { initial: { opacity: 0, y: 24 }, animate: { opacity: 1, y: 0 } },
};

function resolveHref(item: BannerItemDto): string | null {
  if (item.button1Link) return item.button1Link;
  if (item.linkUrl) return item.linkUrl;
  if (item.linkTargetId && item.linkType === 'product') return `/products/${item.linkTargetId}`;
  if (item.linkTargetId && item.linkType === 'category') return `/categories/${item.linkTargetId}`;
  if (item.linkTargetId && item.linkType === 'brand') return `/brands/${item.linkTargetId}`;
  if (item.linkTargetId && item.linkType === 'collection') return `/collections/${item.linkTargetId}`;
  return null;
}

function trackEvent(itemId: string, type: 'impression' | 'click') {
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';
  const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';
  void fetch(`${base}/banners/items/${itemId}/${type}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
    keepalive: true,
  }).catch(() => undefined);
}

interface BannerCardProps {
  item: BannerItemDto;
  priority?: boolean;
  className?: string;
  aspectClassName?: string;
}

/**
 * Mobile gets its own near-square stage, desktop/tablet a wide ~2.5:1 stage —
 * matching the separate desktop/mobile creatives admins upload (see
 * apps/admin/components/banners/banner-slot-form.tsx SIZE_GUIDE). Do not
 * collapse this back to a single ratio: that was the bug where the mobile
 * creative got squeezed into a wide letterbox and cropped by object-cover.
 */
const DEFAULT_ASPECT = 'aspect-square md:aspect-[5/2]';

export function BannerCard({
  item,
  priority = false,
  className,
  aspectClassName = DEFAULT_ASPECT,
}: BannerCardProps) {
  const tracked = useRef(false);
  const href = resolveHref(item);
  // Only darken when there's overlaid text to protect legibility for — many
  // banners are a single pre-designed image with the copy baked in, and an
  // unconditional tint on those just dims the admin's original photo.
  const hasOverlayText = Boolean(item.title || item.subtitle || item.description);
  const overlayOpacity = item.overlayOpacity ?? (hasOverlayText ? 0.35 : 0);
  const anim = ANIMATION_VARIANTS[item.animation ?? 'fade'] ?? ANIMATION_VARIANTS.fade;

  useEffect(() => {
    if (tracked.current) return;
    tracked.current = true;
    trackEvent(item.id, 'impression');
  }, [item.id]);

  const desktopSrc = item.desktopImageUrl;
  const tabletSrc = item.tabletImageUrl || desktopSrc;
  const mobileSrc = item.mobileImageUrl || tabletSrc;

  const content = (
    <motion.div
      className={cn('relative w-full overflow-hidden', aspectClassName, className)}
      {...(anim as object)}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      {/*
        Separate sources per breakpoint, each its own creative — never crop
        desktop onto mobile. object-contain (not cover): promotional banners
        carry discount %, coupon codes, and CTA text that must never be
        clipped. The aspect-ratio container above is sized to the recommended
        upload ratio, so a correctly-sized creative fills it edge-to-edge;
        contain only kicks in as a safety net for off-ratio uploads.
      */}
      <div className="absolute inset-0 bg-mp-surface-muted md:hidden">
        <OptimizedImage
          src={mobileSrc}
          alt={item.title || item.offerTag || item.subtitle || 'Khilona Junction promotional banner'}
          fill
          priority={priority}
          sizes="100vw"
          className="object-contain object-center"
        />
      </div>
      <div className="absolute inset-0 hidden bg-mp-surface-muted md:block lg:hidden">
        <OptimizedImage
          src={tabletSrc}
          alt={item.title || item.offerTag || item.subtitle || 'Khilona Junction promotional banner'}
          fill
          priority={priority}
          sizes="100vw"
          className="object-contain object-center"
        />
      </div>
      <div className="absolute inset-0 hidden bg-mp-surface-muted lg:block">
        <OptimizedImage
          src={desktopSrc}
          alt={item.title || item.offerTag || item.subtitle || 'Khilona Junction promotional banner'}
          fill
          priority={priority}
          sizes="100vw"
          className="object-contain object-center"
        />
      </div>

      {(item.overlayColor || overlayOpacity > 0) && (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: item.overlayColor || '#000',
            opacity: overlayOpacity,
          }}
          aria-hidden
        />
      )}

      <div
        className={cn(
          'absolute inset-0 flex p-6 md:p-10',
          item.textAlign === 'left' && 'items-start text-left',
          item.textAlign === 'right' && 'items-end text-right',
          (!item.textAlign || item.textAlign === 'center') && 'items-center text-center',
          item.verticalAlign === 'top' && 'justify-start',
          item.verticalAlign === 'bottom' && 'justify-end',
          (!item.verticalAlign || item.verticalAlign === 'center') && 'justify-center',
        )}
        style={{ color: item.textColor || '#fff' }}
      >
        <div className="max-w-2xl space-y-3">
          {item.badge ? (
            <span className="inline-block rounded-sm bg-white/20 px-2 py-0.5 text-xs font-semibold uppercase tracking-wide backdrop-blur-sm">
              {item.badge}
            </span>
          ) : null}
          {(item.offerTag || item.discountLabel) && (
            <div className="flex flex-wrap gap-2">
              {item.offerTag ? (
                <span className="text-sm font-medium opacity-90">{item.offerTag}</span>
              ) : null}
              {item.discountLabel ? (
                <span className="text-sm font-bold">{item.discountLabel}</span>
              ) : null}
            </div>
          )}
          {item.title ? (
            <h2 className="text-2xl font-bold tracking-tight md:text-4xl">{item.title}</h2>
          ) : null}
          {item.subtitle ? <p className="text-base opacity-90 md:text-lg">{item.subtitle}</p> : null}
          {item.description ? (
            <p className="hidden text-sm opacity-80 md:block">{item.description}</p>
          ) : null}
          {(item.button1Text || item.button2Text) && (
            <div className="flex flex-wrap gap-3 pt-2">
              {item.button1Text ? (
                <span
                  className={cn(
                    'inline-flex rounded-md px-4 py-2 text-sm font-semibold',
                    item.ctaStyle === 'outline' && 'border border-current bg-transparent',
                    item.ctaStyle === 'secondary' && 'bg-white/20',
                    item.ctaStyle === 'ghost' && 'bg-transparent underline',
                    (!item.ctaStyle || item.ctaStyle === 'primary') && 'bg-white text-neutral-900',
                  )}
                >
                  {item.button1Text}
                </span>
              ) : null}
              {item.button2Text ? (
                <span className="inline-flex rounded-md border border-current px-4 py-2 text-sm font-semibold">
                  {item.button2Text}
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </motion.div>
  );

  if (!href) return content;

  const isExternal = href.startsWith('http');
  if (isExternal || item.openInNewTab) {
    return (
      <a
        href={href}
        target={item.openInNewTab || isExternal ? '_blank' : undefined}
        rel={item.openInNewTab || isExternal ? 'noopener noreferrer' : undefined}
        onClick={() => trackEvent(item.id, 'click')}
        className="block"
      >
        {content}
      </a>
    );
  }

  return (
    <Link href={href} onClick={() => trackEvent(item.id, 'click')} className="block">
      {content}
    </Link>
  );
}
