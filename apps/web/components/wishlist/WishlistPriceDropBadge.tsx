import type { WishlistItem } from '@repo/types';
import { Badge } from '@repo/ui/badge';
import { cn } from '@/lib/utils';

interface WishlistPriceDropBadgeProps {
  item: WishlistItem;
  className?: string;
}

export function WishlistPriceDropBadge({ item, className }: WishlistPriceDropBadgeProps) {
  if (!item.offerBadge) return null;
  return (
    <Badge variant="secondary" className={cn('bg-forest-100 text-forest-800', className)}>
      {item.offerBadge}
    </Badge>
  );
}
