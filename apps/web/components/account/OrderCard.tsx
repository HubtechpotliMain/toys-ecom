import Link from 'next/link';
import { Badge } from '@repo/ui/badge';
import { Card, CardContent } from '@repo/ui/card';
import type { OrderSummary } from '@repo/types';
import { formatPrice } from '@/lib/format';
import { formatDate } from '@/lib/utils';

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
  return (
    <Link href={`/account/orders/${order.id}`}>
      <Card className="transition-shadow hover:shadow-md">
        <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
          <div>
            <p className="font-medium">#{order.orderNumber}</p>
            <p className="text-sm text-muted-foreground">{formatDate(order.createdAt)}</p>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={STATUS_VARIANT[order.status] ?? 'secondary'}>
              {order.status}
            </Badge>
            <span className="font-semibold">{formatPrice(order.totalAmount)}</span>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
