import { ShieldCheck, RotateCcw, CreditCard, Truck } from 'lucide-react';

const TRUST_ITEMS = [
  { icon: ShieldCheck, label: 'Genuine products' },
  { icon: RotateCcw, label: 'Easy returns' },
  { icon: CreditCard, label: 'Secure payment' },
  { icon: Truck, label: 'Fast delivery' },
] as const;

export function CartTrustStrip({ compact = false }: { compact?: boolean }) {
  return (
    <ul
      className={
        compact
          ? 'grid grid-cols-2 gap-2 text-xs text-muted-foreground'
          : 'grid grid-cols-2 gap-3 text-sm text-muted-foreground sm:grid-cols-4'
      }
      aria-label="Shopping guarantees"
    >
      {TRUST_ITEMS.map(({ icon: Icon, label }) => (
        <li key={label} className="flex items-center gap-2">
          <Icon className="h-4 w-4 shrink-0 text-joy-700" aria-hidden />
          <span>{label}</span>
        </li>
      ))}
    </ul>
  );
}
