import { PROMO_STRIP_ITEMS } from '@/lib/navigation';

/** Compact promotional strip — header row 3. Static text, no CLS risk, no motion. */
export function PromoStrip() {
  return (
    <div className="hidden border-b border-mp-border bg-mp-brand-secondary/10 lg:block">
      <div className="container mx-auto flex h-[1.75rem] items-center justify-center gap-mp-11 px-mp-9">
        {PROMO_STRIP_ITEMS.map((item) => (
          <span key={item} className="text-mp-xs font-medium text-mp-text-secondary">
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
