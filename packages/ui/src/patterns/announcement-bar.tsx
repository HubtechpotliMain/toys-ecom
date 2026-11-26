'use client';

import { useEffect, useState } from 'react';

export interface AnnouncementItem {
  id: string;
  message: string;
  linkUrl?: string | null;
  openInNewTab?: boolean;
  isActive?: boolean;
  sortOrder?: number;
}

export interface AnnouncementBarProps {
  /** Multi-item mode: pass an array of announcements for the seamless marquee */
  items?: AnnouncementItem[];
  /** @deprecated Single-message legacy mode — prefer items[] */
  message?: string;
  href?: string | null;
  className?: string;
}

function TrackCopy({ items, prefix }: { items: AnnouncementItem[]; prefix: string }) {
  return (
    <div className="flex shrink-0 items-center px-6 text-xs font-medium text-white">
      {items.map((item, i) => (
        <span key={`${prefix}-${item.id}`} className="flex items-center">
          {item.linkUrl ? (
            <a
              href={item.linkUrl}
              target={item.openInNewTab ? '_blank' : undefined}
              rel={item.openInNewTab ? 'noopener noreferrer' : undefined}
              className="whitespace-nowrap underline-offset-2 transition-colors hover:text-[#FFD600] hover:underline"
            >
              {item.message}
            </a>
          ) : (
            <span className="whitespace-nowrap">{item.message}</span>
          )}
          {i < items.length - 1 && (
            <span className="mx-5 select-none text-[#FFD600]/50" aria-hidden>
              •
            </span>
          )}
        </span>
      ))}
      <span className="mx-5 select-none text-[#FFD600]/50" aria-hidden>•</span>
    </div>
  );
}

export function AnnouncementBar({ items, message, href, className }: AnnouncementBarProps) {
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  // The ticker is the first thing on the page, so a shopper who has scrolled
  // is not looking at it. Left running there it still made the browser
  // rebuild its layers on every frame: on a long product list that was 2 of
  // every 3 seconds of main-thread time, and every tap waited behind it
  // (measured 26 Nov 2026). It only moves while it can be seen.
  const [region, setRegion] = useState<HTMLDivElement | null>(null);
  const [offScreen, setOffScreen] = useState(false);
  useEffect(() => {
    if (!region || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver((entries) => setOffScreen(!entries.some((e) => e.isIntersecting)));
    observer.observe(region);
    return () => observer.disconnect();
  }, [region]);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReducedMotion(mq.matches);
    const handler = (e: MediaQueryListEvent) => setReducedMotion(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  // Multi-item mode
  if (items !== undefined) {
    const active = items.filter((i) => i.isActive !== false);
    if (active.length === 0) return null;

    return (
      <div
        ref={setRegion}
        role="region"
        aria-label="Announcements"
        className={`relative overflow-hidden${className ? ` ${className}` : ''}`}
        style={{ background: '#102A43', height: '36px', maxWidth: '100vw' }}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
      >
        <ul className="sr-only">
          {active.map((item) => (
            <li key={item.id}>{item.message}</li>
          ))}
        </ul>

        {/* A marquee needs something to march past. With a single active
            announcement the track just repeats the same sentence across the
            viewport — eight copies of "Free Shipping on Eligible Orders" reads
            as a glitch, not a promotion. One item gets the static treatment
            that reduced-motion users already get.

            The static line is never truncated: on a 360px phone with battery
            saver on (Android reports that as reduced motion) it used to end in
            "Fast Delive…". When it does not fit, it scrolls sideways under the
            shopper's own finger — moved by them, never automatically. */}
        {reducedMotion || active.length === 1 ? (
          <div
            className="flex h-full items-center overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            aria-hidden
          >
            <p className="mx-auto whitespace-nowrap text-xs font-medium text-white">
              {active.map((i) => i.message).join('  •  ')}
            </p>
          </div>
        ) : (
          <div
            className="flex h-full items-center"
            style={{
              width: 'max-content',
              animation: `kj-marquee 30s linear infinite${paused || offScreen ? ' paused' : ''}`,
            }}
            aria-hidden
          >
            <TrackCopy items={active} prefix="a" />
            <TrackCopy items={active} prefix="b" />
          </div>
        )}
      </div>
    );
  }

  // Legacy single-message mode
  if (!message) return null;
  const moving = !paused && !offScreen && !reducedMotion && message.length > 48;
  const content = (
    <span className="block truncate px-10 text-center text-body-sm font-medium">{message}</span>
  );

  return (
    <div
      ref={setRegion}
      role="region"
      aria-label="Announcement"
      className={`relative min-h-10 overflow-hidden bg-[#102A43] text-white${className ? ` ${className}` : ''}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {href ? (
        <a
          href={href}
          className="flex min-h-10 items-center py-2 transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-joy-700"
        >
          {content}
        </a>
      ) : (
        <div
          className={`flex min-h-10 items-center py-2${moving ? ' animate-marquee whitespace-nowrap' : ''}`}
        >
          {moving ? (
            <>
              <span className="px-4">{message}</span>
              <span className="px-4" aria-hidden>{message}</span>
            </>
          ) : (
            content
          )}
        </div>
      )}
    </div>
  );
}
