import type { SVGProps } from 'react';
import { cn } from '@/lib/utils';

/**
 * One shared definition for every icon a product card repeats.
 *
 * Each card used to inline five lucide <svg>s (heart, cart, eye, scale,
 * truck) plus five stars when rated — ~500 bytes and 2–6 nodes apiece. With
 * 45 cards on the homepage that was ~100 KB of identical markup. The symbols
 * below render once in the root layout; cards reference them with <use>.
 * Stroke styling lives on the symbol, fill on the referencing <svg>, so the
 * existing CSS (`.starFilled`, `.wishlistIconFilled`, colour classes) keeps
 * working unchanged.
 */
export const STAR_SYMBOL_ID = 'kj-star';

const STROKE = {
  fill: 'none',
  stroke: 'currentColor',
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

export type CardIconName = 'heart' | 'cart' | 'eye' | 'scale' | 'truck';

export function StarSprite() {
  return (
    <svg width="0" height="0" aria-hidden focusable="false" style={{ position: 'absolute' }}>
      <symbol id={STAR_SYMBOL_ID} viewBox="0 0 24 24">
        <polygon
          points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </symbol>
      <symbol id="kj-heart" viewBox="0 0 24 24" {...STROKE} strokeWidth="1.75">
        <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      </symbol>
      <symbol id="kj-cart" viewBox="0 0 24 24" {...STROKE} strokeWidth="2">
        <circle cx="8" cy="21" r="1" />
        <circle cx="19" cy="21" r="1" />
        <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
      </symbol>
      <symbol id="kj-eye" viewBox="0 0 24 24" {...STROKE} strokeWidth="2">
        <path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0" />
        <circle cx="12" cy="12" r="3" />
      </symbol>
      <symbol id="kj-scale" viewBox="0 0 24 24" {...STROKE} strokeWidth="1.75">
        <path d="M8 3.1V7a4 4 0 0 0 8 0V3.1" />
        <path d="m9 15-1-1" />
        <path d="m15 15 1-1" />
        <path d="M9 19c-2.8 0-5-2.2-5-5v-4a8 8 0 0 1 16 0v4c0 2.8-2.2 5-5 5Z" />
        <path d="m8 19-2 3" />
        <path d="m16 19 2 3" />
      </symbol>
      <symbol id="kj-truck" viewBox="0 0 24 24" {...STROKE} strokeWidth="1.75">
        <path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2" />
        <path d="M15 18H9" />
        <path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.624l-3.48-4.35A1 1 0 0 0 17.52 8H14" />
        <circle cx="17" cy="18" r="2" />
        <circle cx="7" cy="18" r="2" />
      </symbol>
    </svg>
  );
}

type CardIconProps = Omit<SVGProps<SVGSVGElement>, 'name'> & { name: CardIconName };

/** A card icon drawn from the shared sprite. Size and colour come from className. */
export function CardIcon({ name, className, ...rest }: CardIconProps) {
  return (
    <svg fill="none" aria-hidden className={cn('shrink-0', className)} {...rest}>
      <use href={`#kj-${name}`} />
    </svg>
  );
}
