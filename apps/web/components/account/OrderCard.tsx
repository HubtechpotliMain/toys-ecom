import Link from 'next/link';
import Image from 'next/image';
import { Package } from 'lucide-react';
import { Badge } from '@repo/ui/badge';
import { Card, CardContent } from '@repo/ui/card';
import type { OrderSummary } from '@repo/types';
import { formatPrice, formatStatusLabel } from '@/lib/format';
import { formatDate } from '@/lib/utils';
import { isOptimizableImageHost } from '@/lib/image-utils';

interface OrderCardProps {
  order: OrderSummary;
}

const STATUS_VARIANT: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
  pending: 'secondary',
  confirmed: 'default',
  processing: 'default',
  shipped: 'default',
  delivered: 'default',
  cancelled: 'destructive',
  refunded: 'outline',
};

export function OrderCard({ order }: OrderCardProps) {
  const preview = order.itemsPreview ?? [];
  const extraCount = Math.max(0, order.itemCount - preview.length);

  return (
    <Card className="transition-shadow hover:shadow-md">
      <CardContent className="flex flex-col gap-3 p-4">
        <Link
          href={`/account/orders/${order.id}`}
          className="flex flex-wrap items-center justify-between gap-4"
        >
          <div>
            <p className="font-medium">#{order.orderNumber}</p>
            <p className="text-sm text-muted-foreground">{formatDate(order.createdAt)}</p>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={STATUS_VARIANT[order.status] ?? 'secondary'}>
              {formatStatusLabel(order.status)}
            </Badge>
            <span className="font-semibold">{formatPrice(order.totalAmount)}</span>
          </div>
        </Link>

        {/* What was actually ordered — each thumbnail is its own link to the
            real product page, independent of the card's own link to the
            order detail page, so a customer can jump straight back to a
            product they want to reorder or review. */}
        {preview.length > 0 && (
          <div className="flex items-center gap-2 border-t pt-3">
            {preview.map((item, i) =>
              item.productSlug ? (
                <Link
                  key={i}
                  href={`/products/${item.productSlug}`}
                  aria-label={item.productName}
                  className="relative h-12 w-12 shrink-0 overflow-hidden rounded-md border bg-muted/40"
                >
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt={item.productName}
                      fill
                      className="object-cover"
                      sizes="48px"
                      unoptimized={!isOptimizableImageHost(item.imageUrl)}
                    />
                  ) : (
                    <Package className="absolute inset-0 m-auto h-5 w-5 text-muted-foreground" aria-hidden />
                  )}
                </Link>
              ) : (
                <div
                  key={i}
                  aria-label={item.productName}
                  className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted/40"
                >
                  {item.imageUrl ? (
                    <Image
                      src={item.imageUrl}
                      alt={item.productName}
                      fill
                      className="object-cover"
                      sizes="48px"
                      unoptimized={!isOptimizableImageHost(item.imageUrl)}
                    />
                  ) : (
                    <Package className="h-5 w-5 text-muted-foreground" aria-hidden />
                  )}
                </div>
              ),
            )}
            {extraCount > 0 && (
              <span className="text-xs font-medium text-muted-foreground">+{extraCount} more</span>
            )}
            <p className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
              {preview.map((i) => i.productName).join(', ')}
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
