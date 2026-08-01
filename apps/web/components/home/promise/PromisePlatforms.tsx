'use client';

import { Fragment } from 'react';
import { PROMISE_PLATFORMS } from './promise-data';
import {
  PromiseCard,
  PromiseRailConnector,
  PromiseVerticalRail,
} from './PromiseCard';

/**
 * Desktop (lg+): one connected horizontal railway of 6 station tickets.
 * Mobile/tablet: vertical metro timeline — all visible, no horizontal scroll.
 */
export function PromisePlatforms() {
  return (
    <div className="mt-10 md:mt-12">
      {/* Mobile / tablet — vertical railway */}
      <ol className="mx-auto flex max-w-md flex-col lg:hidden">
        {PROMISE_PLATFORMS.map((platform, index) => (
          <li key={platform.id} className="flex flex-col">
            <PromiseCard platform={platform} index={index} layout="mobile" />
            {index < PROMISE_PLATFORMS.length - 1 ? <PromiseVerticalRail /> : null}
          </li>
        ))}
      </ol>

      {/* Desktop — single connected row */}
      <div className="hidden lg:block">
        <div className="mb-3 flex items-center justify-between px-1" aria-hidden>
          <svg className="h-3.5 w-7 text-foreground/35" viewBox="0 0 28 12" fill="none">
            <rect x="1" y="2" width="16" height="7" rx="1.5" fill="currentColor" />
            <path d="M17 4h5l3 3v2H17V4z" fill="#FFD400" stroke="currentColor" strokeWidth="0.8" />
            <circle cx="6" cy="10" r="1.6" fill="currentColor" />
            <circle cx="13" cy="10" r="1.6" fill="currentColor" />
            <circle cx="22" cy="10" r="1.3" fill="currentColor" />
          </svg>
          <div
            className="mx-3 h-[2px] flex-1"
            style={{
              backgroundImage:
                'repeating-linear-gradient(90deg, rgba(11,18,32,0.18) 0 4px, transparent 4px 9px)',
            }}
          />
          <svg className="h-3.5 w-7 text-foreground/35" viewBox="0 0 28 12" fill="none">
            <rect x="1" y="2" width="16" height="7" rx="1.5" fill="currentColor" />
            <path d="M17 4h5l3 3v2H17V4z" fill="#FFD400" stroke="currentColor" strokeWidth="0.8" />
            <circle cx="6" cy="10" r="1.6" fill="currentColor" />
            <circle cx="13" cy="10" r="1.6" fill="currentColor" />
            <circle cx="22" cy="10" r="1.3" fill="currentColor" />
          </svg>
        </div>

        <ul className="flex w-full items-stretch gap-0">
          {PROMISE_PLATFORMS.map((platform, index) => (
            <Fragment key={platform.id}>
              <li className="min-w-0 flex-1">
                <PromiseCard platform={platform} index={index} layout="desktop" />
              </li>
              {index < PROMISE_PLATFORMS.length - 1 ? (
                <li className="flex shrink-0 list-none" aria-hidden>
                  <PromiseRailConnector />
                </li>
              ) : null}
            </Fragment>
          ))}
        </ul>
      </div>
    </div>
  );
}

