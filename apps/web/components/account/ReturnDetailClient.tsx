'use client';

import { useParams } from 'next/navigation';
import { Badge } from '@repo/ui/badge';
import { Button } from '@repo/ui/button';
import { useReturn, useCancelReturn } from '@/hooks/use-returns';
import { RefundStatusCard } from '@/components/account/RefundStatusCard';
import { formatDateTime } from '@/lib/utils';
import { LoadingRows } from '@/components/common/LoadingRows';

export function ReturnDetailClient() {
  const params = useParams<{ id: string }>();
  const { data: ret, isLoading } = useReturn(params.id);
  const cancelReturn = useCancelReturn();

  if (isLoading) return <LoadingRows rows={3} />;
  if (!ret) return <p className="text-destructive">Return not found.</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Badge className="capitalize">{ret.status}</Badge>
        <span className="text-sm text-muted-foreground">Order #{ret.orderNumber}</span>
      </div>
      <p className="text-sm text-muted-foreground">Submitted {formatDateTime(ret.createdAt)}</p>
      <p><span className="font-medium">Reason:</span> {ret.reason}</p>
      {ret.notes && <p className="text-sm text-muted-foreground">{ret.notes}</p>}

      <div className="space-y-3">
        <h2 className="font-semibold">Items</h2>
        {ret.items.map((item) => (
          <div key={item.id} className="rounded-md border p-3 text-sm">
            <p className="font-medium">{item.productName}</p>
            <p className="text-muted-foreground">Qty: {item.quantity}</p>
          </div>
        ))}
      </div>

      {ret.refund && <RefundStatusCard refund={ret.refund} />}

      {ret.status === 'requested' && (
        <Button
          variant="outline"
          onClick={() => cancelReturn.mutate(params.id)}
          disabled={cancelReturn.isPending}
        >
          Cancel return
        </Button>
      )}
    </div>
  );
}
