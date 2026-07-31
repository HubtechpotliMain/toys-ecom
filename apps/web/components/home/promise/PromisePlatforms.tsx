'use client';

import { cn } from '@/lib/utils';
import { PROMISE_PLATFORMS } from './promise-data';
import { PromiseCard } from './PromiseCard';

/**
 * Mobile: horizontal snap rail (no grid).
 * Desktop: editorial asymmetric 12-col — 3 equal, then wide+medium, then centered.
 */
export function PromisePlatforms() {
  const [a, b, c, d, e, f] = PROMISE_PLATFORMS;

  return (
    <div className="mt-10 md:mt-12">
      <div
        className={cn(
          '-mx-4 flex gap-3 overflow-x-auto px-4 pb-1',
          'snap-x snap-mandatory [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          'md:hidden',
        )}
      >
        {PROMISE_PLATFORMS.map((platform, index) => (
          <PromiseCard key={platform.id} platform={platform} index={index} />
        ))}
      </div>

      <div className="hidden md:grid md:grid-cols-12 md:gap-4 lg:gap-5">
        {a ? <PromiseCard platform={a} index={0} className="md:col-span-4" /> : null}
        {b ? <PromiseCard platform={b} index={1} className="md:col-span-4" /> : null}
        {c ? <PromiseCard platform={c} index={2} className="md:col-span-4" /> : null}
        {d ? <PromiseCard platform={d} index={3} className="md:col-span-7" /> : null}
        {e ? <PromiseCard platform={e} index={4} className="md:col-span-5" /> : null}
        {f ? <PromiseCard platform={f} index={5} className="md:col-span-6 md:col-start-4" /> : null}
      </div>
    </div>
  );
}
