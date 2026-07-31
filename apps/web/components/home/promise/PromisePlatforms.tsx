'use client';

import { cn } from '@/lib/utils';
import { PROMISE_PLATFORMS } from './promise-data';
import { PromiseCard } from './PromiseCard';

export function PromisePlatforms() {
  return (
    <div className="mt-12 md:mt-14">
      {/* Mobile: horizontal snap */}
      <div
        className={cn(
          'flex gap-3 overflow-x-auto pb-2',
          'snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          'md:hidden',
        )}
      >
        {PROMISE_PLATFORMS.map((platform, index) => (
          <PromiseCard key={platform.id} platform={platform} index={index} />
        ))}
      </div>

      {/* Desktop: 3×2 */}
      <div className="hidden gap-4 md:grid md:grid-cols-3 md:gap-5">
        {PROMISE_PLATFORMS.map((platform, index) => (
          <PromiseCard key={platform.id} platform={platform} index={index} />
        ))}
      </div>
    </div>
  );
}
