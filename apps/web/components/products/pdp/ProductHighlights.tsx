'use client';

import type { PdpContent } from '@repo/types';
import { cn } from '@/lib/utils';

interface ProductHighlightsProps {
  items: NonNullable<PdpContent['highlights']>;
}

// Render an icon: if it looks like an emoji (non-ASCII) use it directly,
// otherwise fall back to a coloured spark dot.
function HighlightIcon({ icon }: { icon?: string }) {
  if (icon && /\p{Emoji}/u.test(icon)) {
    return (
      <span className="text-2xl leading-none" aria-hidden>
        {icon}
      </span>
    );
  }
  return <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-spark-500" aria-hidden />;
}

export function ProductHighlights({ items }: ProductHighlightsProps) {
  if (!items?.length) return null;

  return (
    <section aria-label="Why kids love it">
      <h2 className="mb-5 font-display text-lg font-bold text-surface-ink">Why Kids Love It</h2>
      <div
        className={cn(
          'grid gap-3',
          items.length <= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-4',
        )}
      >
        {items.map((item) => (
          <div
            key={item.title}
            className="flex flex-col gap-2 rounded-xl border border-surface-ink/8 bg-white p-4 shadow-soft"
          >
            <HighlightIcon icon={item.icon} />
            <p className="text-sm font-semibold leading-snug text-surface-ink">{item.title}</p>
            {item.description && (
              <p className="text-xs leading-relaxed text-surface-ink-muted">{item.description}</p>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
