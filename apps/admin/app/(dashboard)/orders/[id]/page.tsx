'use client';

import { use, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { StatusBadge } from '@/components/status-badge';
import { fulfillmentApi, ordersApi, shippingApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [notes, setNotes] = useState('');
  const [selectedCourierId, setSelectedCourierId] = useState<number | null>(null);
  const queryClient = getQueryClient();

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(id) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
    await queryClient.invalidateQueries({ queryKey: queryKeys.shipping.shipment(id) });
  };

  const { data: order, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.orders.detail(id),
    queryFn: async () => {
      const res = await ordersApi.get(id);
      return res.data!;
    },
  });

  const { data: shipment } = useQuery({
    queryKey: queryKeys.shipping.shipment(id),
    queryFn: async () => {
      const res = await shippingApi.getShipment(id);
      return res.data as Record<string, unknown> | null;
    },
    enabled: Boolean(order),
  });

  const { data: couriersData } = useQuery({
    queryKey: ['shipping', 'couriers', id],
    queryFn: async () => {
      const res = await shippingApi.couriers(id);
      return res.data as {
        couriers: Array<{
          courier_company_id: number;
          courier_name: string;
          rate: number;
          etd?: string;
        }>;
      };
    },
    enabled: Boolean(order) && ['packed', 'ready_to_ship', 'processing'].includes(order?.status ?? ''),
  });

  const transitionMutation = useMutation({
    mutationFn: async (status: string) => {
      await ordersApi.updateStatus(id, status as never, notes || undefined);
    },
    onSuccess: async () => {
      setNotes('');
      await invalidate();
      toast.success('Order status updated');
    },
    onError: (err: unknown) => {
      toast.error(`Status update failed — ${getQueryErrorMessage(err)}`);
    },
  });

  const cancelMutation = useMutation({
    mutationFn: async () => {
      await ordersApi.cancel(id, notes || 'Cancelled by admin');
    },
    onSuccess: async () => {
      setNotes('');
      await invalidate();
      toast.success('Order cancelled');
    },
    onError: (err: unknown) => {
      toast.error(`Cancel failed — ${getQueryErrorMessage(err)}`);
    },
  });

  const allocateMutation = useMutation({
    mutationFn: () => fulfillmentApi.allocate(id),
    onSuccess: async () => { await invalidate(); toast.success('Stock allocated'); },
    onError: (err: unknown) => { toast.error(`Allocation failed — ${getQueryErrorMessage(err)}`); },
  });
  const startPackMutation = useMutation({
    mutationFn: () => fulfillmentApi.startPack(id),
    onSuccess: async () => { await invalidate(); toast.success('Packing started'); },
    onError: (err: unknown) => { toast.error(`Start pack failed — ${getQueryErrorMessage(err)}`); },
  });
  const completePackMutation = useMutation({
    mutationFn: () => fulfillmentApi.completePack(id, { qualityChecked: true }),
    onSuccess: async () => { await invalidate(); toast.success('Packing complete'); },
    onError: (err: unknown) => { toast.error(`Complete pack failed — ${getQueryErrorMessage(err)}`); },
  });
  const createShipmentMutation = useMutation({
    mutationFn: () => shippingApi.createShipment(id),
    onSuccess: async () => { await invalidate(); toast.success('Shipment created'); },
    onError: (err: unknown) => { toast.error(`Create shipment failed — ${getQueryErrorMessage(err)}`); },
  });
  const assignAwbMutation = useMutation({
    mutationFn: (courierId: number) => shippingApi.assignAwb(id, courierId),
    onSuccess: async () => { await invalidate(); toast.success('AWB assigned'); },
    onError: (err: unknown) => { toast.error(`AWB assignment failed — ${getQueryErrorMessage(err)}`); },
  });
  const labelMutation = useMutation({
    mutationFn: () => shippingApi.generateLabel(id),
    onSuccess: async () => { await invalidate(); toast.success('Shipping label generated'); },
    onError: (err: unknown) => { toast.error(`Label generation failed — ${getQueryErrorMessage(err)}`); },
  });
  const markShippedMutation = useMutation({
    mutationFn: () => shippingApi.markShipped(id),
    onSuccess: async () => { await invalidate(); toast.success('Order marked as shipped'); },
    onError: (err: unknown) => { toast.error(`Mark shipped failed — ${getQueryErrorMessage(err)}`); },
  });

  if (isError) {
    return (
      <>
        <Button variant="ghost" asChild className="mb-4">
          <Link href="/orders">
            <ArrowLeft className="mr-2 h-4 w-4" />
            Back to Orders
          </Link>
        </Button>
        <ErrorState onRetry={() => refetch()} />
      </>
    );
  }

  if (isLoading || !order) {
    return (
      <div className="animate-pulse space-y-4">
        <div className="h-8 w-48 rounded bg-muted" />
        <div className="h-64 rounded bg-muted" />
      </div>
    );
  }

  const allowed = order.allowedTransitions ?? [];
  const timeline = order.statusHistory ?? [];
  const ship = (shipment ?? order.shipment) as Record<string, unknown> | null | undefined;
  const couriers = couriersData?.couriers ?? [];

  return (
    <>
      <Button variant="ghost" asChild className="mb-4">
        <Link href="/orders">
          <ArrowLeft className="mr-2 h-4 w-4" />
          Back to Orders
        </Link>
      </Button>

      <PageHeader
        title={`Order ${order.orderNumber}`}
        description={`Placed on ${formatDateTime(order.createdAt)}`}
        actions={
          <div className="flex gap-2">
            <StatusBadge status={order.status} />
            <StatusBadge status={order.paymentStatus} />
          </div>
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Order Items</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {order.items.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between border-b pb-4 last:border-0"
                >
                  <div>
                    <p className="font-medium">{item.productName}</p>
                    <p className="text-sm text-muted-foreground">
                      {Object.entries(item.variantAttributes)
                        .map(([k, v]) => `${k}: ${v}`)
                        .join(' · ')}
                    </p>
                    <p className="text-sm text-muted-foreground">Qty: {item.quantity}</p>
                  </div>
                  <p className="font-medium">{formatCurrency(item.totalPrice)}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Customer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="font-medium">{order.customerName}</p>
              <p className="text-muted-foreground">{order.customerEmail}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Shipping Address</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm text-muted-foreground">
              <p>{order.shippingAddress['fullName']}</p>
              <p>{order.shippingAddress['line1']}</p>
              {order.shippingAddress['line2'] && <p>{order.shippingAddress['line2']}</p>}
              <p>
                {order.shippingAddress['city']}, {order.shippingAddress['state']}{' '}
                {order.shippingAddress['postalCode']}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex justify-between text-lg font-bold">
                <span>Total</span>
                <span>{formatCurrency(order.totalAmount)}</span>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                placeholder="Notes (optional)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <div className="flex flex-wrap gap-2">
                {allowed.map((status) => (
                  <Button
                    key={status}
                    size="sm"
                    variant="outline"
                    disabled={transitionMutation.isPending}
                    onClick={() => transitionMutation.mutate(status)}
                  >
                    → {status.replace(/_/g, ' ')}
                  </Button>
                ))}
                {order.canCancel ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={cancelMutation.isPending}
                    onClick={() => {
                      if (window.confirm(`Cancel order ${order.orderNumber}? This cannot be undone.`)) {
                        cancelMutation.mutate();
                      }
                    }}
                  >
                    Cancel order
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>
        </div>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg">Fulfillment & Shipping</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2 text-sm">
              <span className="text-muted-foreground">Warehouse:</span>
              <span className="font-mono">
                {order.warehouseId ? order.warehouseId.slice(0, 8) : 'Unassigned'}
              </span>
              {ship?.awbCode ? (
                <>
                  <span className="text-muted-foreground ml-4">AWB:</span>
                  <span className="font-mono">{String(ship.awbCode)}</span>
                </>
              ) : null}
              {ship?.courierName ? (
                <>
                  <span className="text-muted-foreground ml-4">Courier:</span>
                  <span>{String(ship.courierName)}</span>
                </>
              ) : null}
              {ship?.status ? <StatusBadge status={String(ship.status)} /> : null}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={allocateMutation.isPending} onClick={() => allocateMutation.mutate()}>
                Allocate warehouse
              </Button>
              <Button size="sm" variant="outline" disabled={startPackMutation.isPending} onClick={() => startPackMutation.mutate()}>
                Start packing
              </Button>
              <Button size="sm" variant="outline" disabled={completePackMutation.isPending} onClick={() => completePackMutation.mutate()}>
                Complete packing
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const res = await fulfillmentApi.packingSlip(id);
                  const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  window.open(url, '_blank');
                }}
              >
                Packing slip
              </Button>
              <Button size="sm" disabled={createShipmentMutation.isPending} onClick={() => createShipmentMutation.mutate()}>
                Create shipment
              </Button>
              <Button size="sm" variant="outline" disabled={labelMutation.isPending || !ship?.awbCode} onClick={() => labelMutation.mutate()}>
                Generate label
              </Button>
              {ship?.labelUrl ? (
                <Button size="sm" variant="outline" asChild>
                  <a href={String(ship.labelUrl)} target="_blank" rel="noreferrer">Open label</a>
                </Button>
              ) : null}
              {ship?.trackingUrl ? (
                <Button size="sm" variant="outline" asChild>
                  <a href={String(ship.trackingUrl)} target="_blank" rel="noreferrer">Track</a>
                </Button>
              ) : null}
              <Button size="sm" disabled={markShippedMutation.isPending || !ship?.awbCode} onClick={() => markShippedMutation.mutate()}>
                Mark shipped
              </Button>
            </div>

            {couriers.length > 0 ? (
              <div className="space-y-2 rounded-md border p-3">
                <p className="text-sm font-medium">Assign AWB — select courier</p>
                <div className="flex flex-wrap gap-2">
                  {couriers.slice(0, 8).map((c) => (
                    <Button
                      key={c.courier_company_id}
                      size="sm"
                      variant={selectedCourierId === c.courier_company_id ? 'default' : 'outline'}
                      onClick={() => setSelectedCourierId(c.courier_company_id)}
                    >
                      {c.courier_name} · ₹{c.rate}
                      {c.etd ? ` · ${c.etd}` : ''}
                    </Button>
                  ))}
                </div>
                <Button
                  size="sm"
                  disabled={!selectedCourierId || assignAwbMutation.isPending}
                  onClick={() => selectedCourierId && assignAwbMutation.mutate(selectedCourierId)}
                >
                  Assign AWB
                </Button>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle className="text-lg">Order Timeline</CardTitle>
          </CardHeader>
          <CardContent>
            {timeline.length === 0 ? (
              <p className="text-sm text-muted-foreground">No timeline events yet.</p>
            ) : (
              <ol className="relative space-y-4 border-l border-border pl-6">
                {timeline.map((event) => (
                  <li key={event.id} className="relative">
                    <span className="absolute -left-[1.625rem] mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge status={event.toStatus} />
                      {event.actorType ? (
                        <span className="text-xs uppercase text-muted-foreground">{event.actorType}</span>
                      ) : null}
                      <span className="text-xs text-muted-foreground">{formatDateTime(event.createdAt)}</span>
                    </div>
                    {event.fromStatus && event.fromStatus !== event.toStatus ? (
                      <p className="mt-1 text-sm text-muted-foreground">
                        {event.fromStatus} → {event.toStatus}
                      </p>
                    ) : null}
                    {event.notes ? <p className="mt-1 text-sm">{event.notes}</p> : null}
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
