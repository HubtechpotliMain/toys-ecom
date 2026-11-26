import type { ComponentType } from 'react';
import { Banknote, Lock, RotateCcw, ShieldCheck, Truck } from 'lucide-react';
import type { ProductTrustBullet } from '@repo/types';

const ICONS: Record<string, ComponentType<{ className?: string; 'aria-hidden'?: boolean }>> = {
  'shield-check': ShieldCheck,
  shield: ShieldCheck,
  // The API sends `refresh` for returns; it used to fall through to the shield.
  refresh: RotateCcw,
  'rotate-ccw': RotateCcw,
  lock: Lock,
  truck: Truck,
  cod: Banknote,
};

/**
 * Cash on delivery is a site-wide policy, not a per-product fact: checkout
 * offers it on every order (CheckoutPaymentMethods, with a small handling fee
 * shown there before the order is placed). Indian parents look for it before
 * anything else, so it is listed here even though the product's own trust data
 * does not carry it.
 */
const COD_PROMISE: ProductTrustBullet = {
  icon: 'cod',
  title: 'Cash on delivery',
  description: 'Pay in cash when the parcel arrives. Any handling fee is shown at checkout.',
};

interface ProductTrustStripProps {
  items: ProductTrustBullet[];
}

/**
 * The shop's promises, as a plain two-column list.
 *
 * Quiet grey line icons and ink labels: these are reassurance, not offers, and
 * four differently tinted icon tiles made them louder than the price. Labels
 * wrap rather than truncate — "Genuine Pro…" was worse than no badge at all.
 * Everything except COD comes from the product's own trust data.
 */
export function ProductTrustStrip({ items }: ProductTrustStripProps) {
  const hasCod = items.some((i) => /cash on delivery|\bcod\b/i.test(i.title));
  const promises = hasCod ? items : [...items, COD_PROMISE];
  if (!promises.length) return null;

  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-3 py-4" aria-label="Our promises">
      {promises.map((item) => {
        const Icon = ICONS[item.icon] ?? ShieldCheck;
        return (
          <li key={item.title} className="flex items-start gap-2 text-sm" title={item.description || undefined}>
            <Icon className="mt-0.5 h-4 w-4 shrink-0 text-surface-ink-muted" aria-hidden />
            <span className="font-medium leading-snug text-surface-ink">{item.title}</span>
          </li>
        );
      })}
    </ul>
  );
}
