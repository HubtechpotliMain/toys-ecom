'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import type { BannerItemDto } from '@repo/types';
import { mediaUrl } from '@/lib/media-url';
import { renditionSources } from '@/lib/rendition-sources';
import { StoredImage } from '@/components/performance/StoredImage';
import { cn } from '@/lib/utils';
import { createImpressionTracker } from '@/lib/banner-impressions';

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

export function resolveHref(item: BannerItemDto): string | null {
  if (item.button1Link) return item.button1Link;
  if (item.linkUrl) return item.linkUrl;
  if (item.linkTargetId && item.linkType === 'product') return `/products/${item.linkTargetId}`;
  if (item.linkTargetId && item.linkType === 'category') return `/categories/${item.linkTargetId}`;
  if (item.linkTargetId && item.linkType === 'subcategory') return `/categories/${item.linkTargetId}`;
  if (item.linkTargetId && item.linkType === 'brand') return `/brands/${item.linkTargetId}`;
  if (item.linkTargetId && item.linkType === 'collection') return `/collections/${item.linkTargetId}`;
  return null;
}

export function shouldOpenInNewTab(item: BannerItemDto, href: string | null = resolveHref(item)) {
  if (!href) return false;

  const normalizedHref = href.trim();

  // Relative paths and anchors are always same-tab
  const isRelative =
    normalizedHref.startsWith('/') ||
    normalizedHref.startsWith('?') ||
    normalizedHref.startsWith('#');

  if (isRelative) return false;

  // Named internal link types are always same-tab
  const isInternalType =
    item.linkType === 'product' ||
    item.linkType === 'category' ||
    item.linkType === 'subcategory' ||
    item.linkType === 'brand' ||
    item.linkType === 'collection';

  if (isInternalType) return false;

  // Explicitly marked external → new tab
  if (item.linkType === 'external') return true;

  // Absolute URL: same-origin stays in same tab, truly external opens new tab.
  // Use NEXT_PUBLIC_STORE_DOMAIN (available on both server and client) so SSR
  // and client render agree and there is no hydration mismatch.
  const hasProtocol = /^[a-z][a-z\d+\-.]*:\/\//i.test(normalizedHref);
  if (hasProtocol) {
    try {
      const url = new URL(normalizedHref);
      const STORE_DOMAINS = (process.env.NEXT_PUBLIC_STORE_DOMAIN ?? '')
        .split(',')
        .map((d) => d.trim())
        .filter(Boolean);
      const isStoreDomain = STORE_DOMAINS.some(
        (d) => url.hostname === d || url.hostname.endsWith(`.${d}`),
      );
      if (isStoreDomain) return false;
    } catch {
      // unparseable — treat as external
    }
    return true;
  }

  // mailto:, tel:, etc. — new tab
  if (/^(?:mailto:|tel:|sms:)/i.test(normalizedHref)) return true;

  // custom/unknown — respect the openInNewTab flag
  return item.openInNewTab === true;
}

/**
 * Alt text for the banner image. Many banners are a single designed image with
 * no admin-entered title, which used to leave the literal word "Banner" as alt
 * on every slide (38 identical alts on the live homepage). Prefer the real
 * copy, then a descriptive generic that at least names the store.
 */
export function resolveBannerAlt(item: BannerItemDto): string {
  const text = [item.title, item.subtitle, item.badge, item.offerTag].find(
    (v) => typeof v === 'string' && v.trim().length > 0,
  );
  return text ? text.trim() : 'Khilona Junction toy offer banner';
}

function postEvent(itemId: string, type: 'impression' | 'click') {
  const path = typeof window !== 'undefined' ? window.location.pathname : '/';
  const base = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';
  return fetch(`${base}/banners/items/${itemId}/${type}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
    keepalive: true,
  });
}

function trackEvent(itemId: string, type: 'impression' | 'click') {
  void postEvent(itemId, type).catch(() => undefined);
}

/** One per page load: counts a banner when it is actually seen (see lib/banner-impressions.ts). */
const observeImpression = createImpressionTracker((id) => postEvent(id, 'impression'));

interface BannerCardProps {
  item: BannerItemDto;
  priority?: boolean;
  className?: string;
  aspectClassName?: string;
  compact?: boolean;
}

export function BannerCard({
  item,
  priority = false,
  className,
  aspectClassName = 'aspect-[21/9] md:aspect-[21/9]',
  compact = false,
}: BannerCardProps) {
  const cardRef = useRef<HTMLDivElement>(null);
  const href = resolveHref(item);
  const bannerAlt = resolveBannerAlt(item);
  const shouldUseNewTab = shouldOpenInNewTab(item, href);
  const linkAriaLabel = item.title || item.subtitle || item.badge || item.offerTag || 'Shop promotional banner';
  // Only darken when there's overlaid text to protect legibility for — many
  // banners are a single pre-designed image with the copy baked in, and an
  // unconditional tint on those just dims the admin's original photo.
  const hasOverlayText = Boolean(item.title || item.subtitle || item.description);
  const overlayOpacity = item.overlayOpacity ?? (hasOverlayText ? 0.35 : 0);
  // Priority images are LCP candidates — skip entrance animation so the hero
  // is never hidden behind opacity:0 while waiting for framer-motion to mount.
  const anim = priority
    ? ANIMATION_VARIANTS.none
    : (ANIMATION_VARIANTS[item.animation ?? 'fade'] ?? ANIMATION_VARIANTS.fade);

  useEffect(() => observeImpression(cardRef.current, item.id), [item.id]);

  const desktopSrc = item.desktopImageUrl;
  const tabletSrc = item.tabletImageUrl || desktopSrc;
  const mobileSrc = item.mobileImageUrl || tabletSrc;
  // When the admin supplied only one image, all three resolve to it — rendering
  // three <img> elements then downloads three renditions of the same picture.
  const sameSourceEverywhere = mobileSrc === tabletSrc && tabletSrc === desktopSrc;

  // Stored renditions for each crop (webp <=1280px instead of ~2000px
  // originals). If any rendition fails to load, fall back to the originals.
  const [renditionsFailed, setRenditionsFailed] = useState(false);
  const variantsFor = (url: string | null | undefined) =>
    renditionsFailed || !url
      ? undefined
      : url === item.mobileImageUrl
        ? item.mobileImageUrlVariants
        : url === item.tabletImageUrl
          ? item.tabletImageUrlVariants
          : url === item.desktopImageUrl
            ? item.desktopImageUrlVariants
            : undefined;
  const pictureSrc = (url: string | null | undefined) => {
    const sources = url ? renditionSources(url, variantsFor(url), 'detail') : null;
    return sources?.srcSet ?? sources?.src ?? mediaUrl(url ?? '');
  };

  const content = (
    <motion.div
      ref={cardRef}
      className={cn('relative w-full overflow-hidden', aspectClassName, className)}
      {...(anim as object)}
      transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
    >
      {/*
        All three breakpoint variants used to render with priority. `display: none`
        does not stop a browser fetching an <img>, and `priority` emits a
        <link rel="preload"> for each — so a phone preloaded the tablet and
        desktop heroes too, the desktop one at up to 1440px wide.

        Worse, when the admin uploads only a desktop image the fallback chain
        above makes all three the same URL with three *different* `sizes`
        strings, so the browser fetched three separately-optimised renditions of
        one picture.
      */}
      {sameSourceEverywhere ? (
        // The common case: one image, one `sizes` covering every breakpoint.
        <div className="absolute inset-0">
          <StoredImage
            src={desktopSrc}
            variants={variantsFor(desktopSrc)}
            alt={bannerAlt}
            priority={priority}
            sizes="(max-width: 1023px) 100vw, min(80vw, 1440px)"
            className="object-cover object-center"
          />
        </div>
      ) : (
        // Genuinely art-directed crops. One <picture>: the browser evaluates
        // the media queries and downloads exactly one crop. Three separate
        // <img> elements (hidden with CSS) made every desktop visit download
        // the eager mobile crop as well, because display:none does not stop an
        // eager image. md = 768px and lg = 1024px, matching the Tailwind
        // breakpoints the layout uses.
        <picture>
          <source media="(min-width: 1024px)" srcSet={pictureSrc(desktopSrc)} sizes="min(80vw, 1440px)" />
          <source media="(min-width: 768px)" srcSet={pictureSrc(tabletSrc)} sizes="100vw" />
          <img
            src={mediaUrl(mobileSrc)}
            srcSet={pictureSrc(mobileSrc)}
            sizes="100vw"
            onError={renditionsFailed ? undefined : () => setRenditionsFailed(true)}
            alt={bannerAlt}
            className="absolute inset-0 h-full w-full object-cover object-center"
            loading={priority ? 'eager' : 'lazy'}
            fetchPriority={priority ? 'high' : 'auto'}
            decoding="async"
          />
        </picture>
      )}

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
          'absolute inset-0 flex',
          compact ? 'p-4 md:p-6 lg:p-8' : 'p-6 md:p-10',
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
            <h2
              className={cn(
                'font-bold tracking-tight',
                compact ? 'text-xl md:text-2xl lg:text-3xl' : 'text-2xl md:text-4xl',
              )}
            >
              {item.title}
            </h2>
          ) : null}
          {item.subtitle ? (
            <p className={cn('opacity-90', compact ? 'text-sm md:text-base' : 'text-base md:text-lg')}>
              {item.subtitle}
            </p>
          ) : null}
          {item.description && !compact ? (
            <p className="hidden text-sm opacity-80 md:block">{item.description}</p>
          ) : null}
          {(item.button1Text || item.button2Text) && (
            <div className="flex flex-wrap gap-3 pt-2">
              {item.button1Text ? (
                <span
                  className={cn(
                    'inline-flex rounded-md text-sm font-semibold',
                    compact ? 'px-3 py-1.5' : 'px-4 py-2',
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
                <span
                  className={cn(
                    'inline-flex rounded-md border border-current text-sm font-semibold',
                    compact ? 'px-3 py-1.5' : 'px-4 py-2',
                  )}
                >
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

  return (
    <Link
      href={href}
      onClick={() => trackEvent(item.id, 'click')}
      className="block"
      target={shouldUseNewTab ? '_blank' : undefined}
      rel={shouldUseNewTab ? 'noopener noreferrer' : undefined}
      aria-label={linkAriaLabel}
    >
      {content}
    </Link>
  );
}
