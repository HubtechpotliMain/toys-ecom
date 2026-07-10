'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '../lib/utils';

export interface AnnouncementBarProps {
  /** Single promo message — max one active per storefront spec */
  message: string;
  href?: string | null;
  className?: string;
}

export function AnnouncementBar({ message, href, className }: AnnouncementBarProps) {
  const [dismissed, setDismissed] = useState(false);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    const stored = sessionStorage.getItem('kj-announcement-dismissed');
    if (stored === '1') setDismissed(true);
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  if (dismissed || !message) return null;

  const content = (
    <span className="block truncate px-10 text-center text-body-sm font-medium">{message}</span>
  );

  return (
    <div
      role="region"
      aria-label="Announcement"
      className={cn(
        'relative min-h-10 overflow-hidden bg-[#FFFFE0] text-surface-ink',
        className,
      )}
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
          className={cn(
            'flex min-h-10 items-center py-2',
            !paused && !reducedMotion && message.length > 48 && 'animate-marquee whitespace-nowrap',
          )}
        >
          {!paused && !reducedMotion && message.length > 48 ? (
            <>
              <span className="px-4">{message}</span>
              <span className="px-4" aria-hidden>
                {message}
              </span>
            </>
          ) : (
            content
          )}
        </div>
      )}
      <button
        type="button"
        className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full transition-colors hover:bg-black/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-joy-700"
        onClick={() => {
          sessionStorage.setItem('kj-announcement-dismissed', '1');
          setDismissed(true);
        }}
        aria-label="Dismiss announcement"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </div>
  );
}
