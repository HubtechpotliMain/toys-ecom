'use client';

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { cn } from '../lib/utils';

export interface AnnouncementBarProps {
  messages: string[];
  className?: string;
}

export function AnnouncementBar({ messages, className }: AnnouncementBarProps) {
  const [dismissed, setDismissed] = useState(false);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const stored = sessionStorage.getItem('kj-announcement-dismissed');
    if (stored === '1') setDismissed(true);
  }, []);

  if (dismissed || !messages.length) return null;

  const text = messages.join('   •   ');

  return (
    <div
      className={cn('relative overflow-hidden bg-joy-700 text-joy-50', className)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className={cn('flex whitespace-nowrap py-2 text-sm font-medium', !paused && 'animate-marquee')}>
        <span className="px-4">{text}</span>
        <span className="px-4" aria-hidden>
          {text}
        </span>
      </div>
      <button
        type="button"
        className="absolute right-2 top-1/2 -translate-y-1/2 rounded-full p-1 hover:bg-white/10"
        onClick={() => {
          sessionStorage.setItem('kj-announcement-dismissed', '1');
          setDismissed(true);
        }}
        aria-label="Dismiss announcements"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
