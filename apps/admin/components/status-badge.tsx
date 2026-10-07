import {
  Ban,
  CheckCheck,
  CircleCheck,
  CircleDashed,
  Clock,
  Package,
  PackageCheck,
  RotateCcw,
  Truck,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { Badge } from '@repo/ui/badge';
import { getStatusColor } from '@/lib/utils';

interface StatusBadgeProps {
  status: string;
}

/**
 * Per-status glyph.
 *
 * The badge previously carried a generic dot, so every pill on the screen was
 * the same shape and only its colour distinguished it. That reads as a wall of
 * identical chips when scanning fifty rows, and conveys nothing at all to an
 * operator who cannot separate the hues. An icon makes each state recognisable
 * by silhouette before colour is processed at all.
 *
 * Statuses not listed here keep the neutral dot — this map is display sugar,
 * never a source of truth about which statuses exist.
 */
const STATUS_ICONS: Record<string, LucideIcon> = {
  pending: Clock,
  awaiting_payment: Clock,
  on_hold: Clock,
  queued: Clock,
  scheduled: Clock,

  confirmed: CircleCheck,
  processing: CircleDashed,

  packed: Package,
  ready_to_ship: PackageCheck,

  shipped: Truck,
  out_for_delivery: Truck,
  in_transit: Truck,

  delivered: CheckCheck,
  completed: CheckCheck,

  cancelled: Ban,
  failed: TriangleAlert,

  refunded: RotateCcw,
  partially_refunded: RotateCcw,
  partially_returned: RotateCcw,
};

export function StatusBadge({ status }: StatusBadgeProps) {
  if (!status) return <span className="text-muted-foreground">—</span>;
  const Icon = STATUS_ICONS[status];
  const label = status.replace(/_/g, ' ');

  return (
    <Badge variant={getStatusColor(status)} className="gap-1.5 whitespace-nowrap capitalize">
      {Icon ? (
        <Icon className="h-3 w-3 shrink-0" aria-hidden />
      ) : (
        <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden />
      )}
      {label}
    </Badge>
  );
}
