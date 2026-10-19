'use client';

import { use, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@repo/ui/card';
import { PageHeader } from '@/components/page-header';
import { ErrorState } from '@/components/error-state';
import { OrderStatusBadge, PaymentStateBadge, ShipmentBadge } from '@/components/orders/order-badges';
import { OrderMoneyCard, OrderPaymentCard } from '@/components/orders/order-payment-card';
import { OrderNextStep } from '@/components/orders/order-next-step';
import { OrderPackageCard, type PackageCardReadiness } from '@/components/orders/order-package-card';
import { FulfillmentStepper } from '@/components/orders/fulfillment-stepper';
import { buildFulfillmentSteps } from '@/components/orders/build-fulfillment-steps';
import { ShiprocketErrorPanel } from '@/components/orders/shiprocket-error-panel';
import {
  ShippingReadinessPanel,
  type ShipmentReadiness,
} from '@/components/orders/ShippingReadinessPanel';
import { OrderItemsCard } from '@/components/orders/order-items-card';
import { OrderTimelineCard } from '@/components/orders/order-timeline-card';
import { fulfillmentApi, ordersApi, shippingApi, warehouseApi } from '@/lib/api';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { formatCurrency, formatDateTime } from '@/lib/utils';
import { getQueryClient } from '@/lib/query-client';
import { toast } from 'sonner';
import { useAdminPermissions } from '@/lib/permissions';
import type { CodCollectionInput } from '@/components/orders/record-cod-collection';

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const [notes, setNotes] = useState('');
  const [selectedCourierId, setSelectedCourierId] = useState<number | null>(null);
  const [invoiceLoading, setInvoiceLoading] = useState(false);
  /** Last Create-shipment failure, rendered as an actionable panel in the step. */
  const [shipmentError, setShipmentError] = useState<unknown>(null);
  const queryClient = getQueryClient();

  const invalidate = async () => {
    await queryClient.invalidateQueries({ queryKey: queryKeys.orders.detail(id) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
    await queryClient.invalidateQueries({ queryKey: queryKeys.shipping.shipment(id) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.fulfillment.packingJob(id) });
    await queryClient.invalidateQueries({ queryKey: queryKeys.shipping.readiness(id) });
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

  const { data: packingJob } = useQuery({
    queryKey: queryKeys.fulfillment.packingJob(id),
    queryFn: async () => {
      const res = await fulfillmentApi.packingJob(id);
      return res.data as { status: string; completedAt?: string | null } | null;
    },
    enabled: Boolean(order),
  });

  /**
   * Shipping readiness drives the package panel above "Create shipment". It is
   * fetched independently of the shipment row because its whole purpose is to
   * describe orders that have no shipment yet.
   */
  const { data: readiness } = useQuery({
    queryKey: queryKeys.shipping.readiness(id),
    queryFn: async () => {
      const res = await shippingApi.readiness(id);
      return res.data as ShipmentReadiness;
    },
    enabled: Boolean(order),
  });

  const recordPackageMutation = useMutation({
    mutationFn: (pkg: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number; reason?: string }) =>
      fulfillmentApi.recordPackage(id, pkg),
    onSuccess: async () => {
      await invalidate();
      toast.success('Package details saved');
    },
  });

  const { data: warehouses } = useQuery({
    queryKey: ['warehouses', 'list'],
    queryFn: async () => {
      const res = await warehouseApi.list();
      const payload = res.data as { id: string; name: string }[] | { items: { id: string; name: string }[] };
      return Array.isArray(payload) ? payload : payload?.items ?? [];
    },
    enabled: Boolean(order),
  });

  const ship = (shipment ?? order?.shipment) as Record<string, unknown> | null | undefined;

  const warehouseAllocated = Boolean(order?.warehouseId);
  const packStarted = Boolean(packingJob);
  const packCompleted = packingJob?.status === 'completed';
  const shipmentCreated = Boolean(ship && (ship['id'] || ship['status']));
  const awbAssigned = Boolean(ship?.['awbCode']);
  const labelGenerated = Boolean(ship?.['labelUrl']);
  const markedShipped =
    Boolean(order && ['shipped', 'out_for_delivery', 'delivered', 'completed'].includes(order.status)) ||
    Boolean(
      ship?.['status'] &&
        ['shipped', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered'].includes(String(ship['status'])),
    );

  const { data: couriersData } = useQuery({
    queryKey: ['shipping', 'couriers', id],
    queryFn: async () => {
      const res = await shippingApi.couriers(id);
      return res.data as {
        couriers: Array<{ courier_company_id: number; courier_name: string; rate: number; etd?: string }>;
      };
    },
    enabled: Boolean(order) && shipmentCreated && !awbAssigned,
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
    onError: (err: unknown) => toast.error(`Status update failed — ${getQueryErrorMessage(err)}`),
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
    onError: (err: unknown) => toast.error(`Cancel failed — ${getQueryErrorMessage(err)}`),
  });

  const allocateMutation = useMutation({
    mutationFn: () => fulfillmentApi.allocate(id),
    onSuccess: async () => { await invalidate(); toast.success('Stock allocated'); },
    onError: (err: unknown) => toast.error(`Allocation failed — ${getQueryErrorMessage(err)}`),
  });
  const startPackMutation = useMutation({
    mutationFn: () => fulfillmentApi.startPack(id),
    onSuccess: async () => { await invalidate(); toast.success('Packing started'); },
    onError: (err: unknown) => toast.error(`Start pack failed — ${getQueryErrorMessage(err)}`),
  });
  const completePackMutation = useMutation({
    mutationFn: () => fulfillmentApi.completePack(id, { qualityChecked: true }),
    onSuccess: async () => { await invalidate(); toast.success('Packing complete'); },
    onError: (err: unknown) => toast.error(`Complete pack failed — ${getQueryErrorMessage(err)}`),
  });
  const createShipmentMutation = useMutation({
    mutationFn: () => shippingApi.createShipment(id),
    onSuccess: async () => {
      setShipmentError(null);
      await invalidate();
      toast.success('Shipment created');
    },
    // The toast is the alert; the panel is the diagnosis. A wrong pickup
    // location needs the account's real location names in front of the admin,
    // and those do not fit — or persist — in a toast.
    onError: (err: unknown) => {
      setShipmentError(err);
      toast.error(`Create shipment failed — ${getQueryErrorMessage(err)}`);
    },
  });
  const assignAwbMutation = useMutation({
    mutationFn: (courierId: number) => shippingApi.assignAwb(id, courierId),
    onSuccess: async () => { await invalidate(); toast.success('AWB assigned'); },
    onError: (err: unknown) => toast.error(`AWB assignment failed — ${getQueryErrorMessage(err)}`),
  });
  const labelMutation = useMutation({
    mutationFn: () => shippingApi.generateLabel(id),
    onSuccess: async () => { await invalidate(); toast.success('Shipping label generated'); },
    onError: (err: unknown) => toast.error(`Label generation failed — ${getQueryErrorMessage(err)}`),
  });
  const { can } = useAdminPermissions();
  const codCollectionMutation = useMutation({
    mutationFn: (input: CodCollectionInput) => ordersApi.recordCodCollection(id, input),
    onSuccess: async () => {
      await invalidate();
      toast.success('COD collection recorded');
    },
  });
  const markShippedMutation = useMutation({
    mutationFn: () => shippingApi.markShipped(id),
    onSuccess: async () => { await invalidate(); toast.success('Order marked as shipped'); },
    onError: (err: unknown) => toast.error(`Mark shipped failed — ${getQueryErrorMessage(err)}`),
  });

  const downloadInvoice = async () => {
    setInvoiceLoading(true);
    try {
      const blob = await ordersApi.downloadInvoice(id);
      saveBlob(blob, `invoice-${order?.orderNumber ?? id}.pdf`);
    } catch (err) {
      toast.error(`Invoice download failed — ${getQueryErrorMessage(err)}`);
    } finally {
      setInvoiceLoading(false);
    }
  };

  const downloadPackingSlip = async () => {
    const res = await fulfillmentApi.packingSlip(id);
    const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
    saveBlob(blob, `packing-slip-${order?.orderNumber ?? id}.json`);
  };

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

  // Server-filtered: lifecycle-legal AND permitted by the payment policy.
  const allowed = order.adminTransitions ?? [];
  const fulfillment = order.fulfillment;
  const fulfillmentBlocked = Boolean(fulfillment && !fulfillment.paymentSettled);
  const timeline = order.statusHistory ?? [];
  const couriers = couriersData?.couriers ?? [];
  const warehouseName = warehouses?.find((w) => w.id === order.warehouseId)?.name;

  const steps = buildFulfillmentSteps({
    warehouseAllocated,
    warehouseLabel: warehouseName ?? order.warehouseId?.slice(0, 8) ?? 'Unassigned',
    packStarted,
    packCompleted,
    shipmentCreated,
    awbAssigned,
    labelGenerated,
    markedShipped,
    courierName: ship?.['courierName'] ? String(ship['courierName']) : undefined,
    awbCode: ship?.['awbCode'] ? String(ship['awbCode']) : undefined,
    labelUrl: ship?.['labelUrl'] ? String(ship['labelUrl']) : undefined,
    trackingUrl: ship?.['trackingUrl'] ? String(ship['trackingUrl']) : undefined,
    couriers,
    selectedCourierId,
    onSelectCourier: setSelectedCourierId,
    onDownloadPackingSlip: () => void downloadPackingSlip(),
    // The package panel sits inside the "Create shipment" step so an admin can
    // supply missing measurements without leaving the fulfillment pipeline.
    shipmentExtra:
      shipmentError && !shipmentCreated ? (
        <div className="space-y-3">
          <ShiprocketErrorPanel error={shipmentError} />
          {readiness ? (
            <ShippingReadinessPanel
              readiness={readiness}
              onSave={async (pkg) => {
                await recordPackageMutation.mutateAsync(pkg);
              }}
            />
          ) : null}
        </div>
      ) : readiness && !shipmentCreated ? (
        <ShippingReadinessPanel
          readiness={readiness}
          onSave={async (pkg) => {
            await recordPackageMutation.mutateAsync(pkg);
          }}
          // The order snapshot carries the variant SKU, not a product id, so
          // send the admin to the catalog pre-filtered on it rather than
          // guessing a product route.
          onEditProductShipping={
            readiness.variantsMissingWeight[0] ?? readiness.variantsMissingDimensions[0]
              ? () =>
                  window.open(
                    `/products?search=${encodeURIComponent(
                      readiness.variantsMissingWeight[0] ?? readiness.variantsMissingDimensions[0]!,
                    )}`,
                    '_blank',
                  )
              : undefined
          }
        />
      ) : null,
    shipmentReady: readiness?.ready ?? false,
    allocateMutation,
    startPackMutation,
    completePackMutation,
    createShipmentMutation,
    assignAwbMutation,
    labelMutation,
    markShippedMutation,
  });

  return (
    <div className="min-w-0">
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
          <div className="flex flex-wrap items-center gap-2">
            <OrderStatusBadge status={order.status} />
            <PaymentStateBadge paymentState={fulfillment?.paymentState} paymentMethod={order.paymentMethod} />
            <ShipmentBadge
              orderStatus={order.status}
              shipment={
                ship
                  ? {
                      status: ship['status'] ? String(ship['status']) : null,
                      awbCode: ship['awbCode'] ? String(ship['awbCode']) : null,
                      hasLabel: Boolean(ship['labelUrl']),
                    }
                  : null
              }
            />
            <Button size="sm" variant="outline" loading={invoiceLoading} onClick={() => void downloadInvoice()}>
              <FileText className="mr-1.5 h-4 w-4" />
              Invoice
            </Button>
          </div>
        }
      />

      <OrderNextStep
        order={order}
        busy={startPackMutation.isPending || createShipmentMutation.isPending || labelMutation.isPending || markShippedMutation.isPending}
        handlers={{
          begin_processing: () => startPackMutation.mutate(),
          create_shipment: () => createShipmentMutation.mutate(),
          print_label: () => labelMutation.mutate(),
          mark_shipped: () => markShippedMutation.mutate(),
          track_shipment: ship?.['trackingUrl']
            ? () => window.open(String(ship['trackingUrl']), '_blank', 'noopener,noreferrer')
            : undefined,
          verify_payment: () => document.getElementById('payment')?.scrollIntoView({ behavior: 'smooth' }),
          investigate_payment_failure: () => document.getElementById('payment')?.scrollIntoView({ behavior: 'smooth' }),
          record_cod_collection: () => document.getElementById('payment')?.scrollIntoView({ behavior: 'smooth' }),
        }}
      />

      <div className="grid gap-6 lg:grid-cols-3">
        <OrderItemsCard items={order.items} />

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Customer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="font-medium">{order.customerName}</p>
              {order.customerPhone ? (
                <p className="break-all text-foreground">{order.customerPhone}</p>
              ) : null}
              {order.customerEmail ? (
                <p className="break-all text-muted-foreground">{order.customerEmail}</p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Shipping Address</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm text-muted-foreground">
              <p className="font-medium text-foreground">{order.shippingAddress['fullName']}</p>
              <p>{order.shippingAddress['line1']}</p>
              {order.shippingAddress['line2'] && <p>{order.shippingAddress['line2']}</p>}
              <p>
                {order.shippingAddress['city']}, {order.shippingAddress['state']}{' '}
                {order.shippingAddress['postalCode']}
              </p>
              {order.shippingAddress['phone'] ? <p>{order.shippingAddress['phone']}</p> : null}
            </CardContent>
          </Card>

          <OrderPackageCard
            readiness={readiness as PackageCardReadiness | undefined}
            canEdit={can('orders:ship')}
            saving={recordPackageMutation.isPending}
            onSave={(pkg) => recordPackageMutation.mutateAsync(pkg)}
            shipment={
              ship
                ? {
                    courierName: ship['courierName'] ? String(ship['courierName']) : null,
                    awbCode: ship['awbCode'] ? String(ship['awbCode']) : null,
                    labelUrl: ship['labelUrl'] ? String(ship['labelUrl']) : null,
                    trackingUrl: ship['trackingUrl'] ? String(ship['trackingUrl']) : null,
                  }
                : null
            }
          />

          <OrderMoneyCard order={order} />

          <OrderPaymentCard
            order={order}
            canRecordCod={can('payments:write')}
            recordingCod={codCollectionMutation.isPending}
            onRecordCod={(input) => codCollectionMutation.mutateAsync(input)}
          />

          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Actions</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <input
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                placeholder="Notes (required for a delivery override)"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              {allowed.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  {fulfillmentBlocked
                    ? 'No status changes are available until the payment is settled.'
                    : 'No manual status changes apply to this order. Confirmation, refunds and cancellation run through their own workflows.'}
                </p>
              ) : null}
              <div className="flex flex-wrap gap-2">
                {allowed.map((status) => (
                  <Button
                    key={status}
                    size="sm"
                    variant="outline"
                    disabled={transitionMutation.isPending}
                    onClick={() => {
                      const isOverride = status === 'delivered' || status === 'completed';
                      if (isOverride && notes.trim().length < 10) {
                        toast.error('Marking an order delivered by hand overrides the courier’s tracking. Enter a reason (10+ characters) in the notes box first.');
                        return;
                      }
                      if (window.confirm(`${isOverride ? 'Manual override: m' : 'M'}ove order ${order.orderNumber} to "${status.replace(/_/g, ' ')}"?`)) {
                        transitionMutation.mutate(status);
                      }
                    }}
                  >
                    → {status.replace(/_/g, ' ')}{status === 'delivered' || status === 'completed' ? ' (override)' : ''}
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
            <p className="text-sm text-muted-foreground">
              Each stage runs once, in order — completed stages are locked so they can&apos;t be triggered twice.
              There&apos;s no rewind button here: to reverse a shipped order, cancel it or open a return instead.
            </p>
          </CardHeader>
          <CardContent>
            {fulfillmentBlocked ? (
              <p className="rounded-md border border-dashed px-4 py-6 text-center text-sm text-muted-foreground">
                Fulfillment is blocked: {fulfillment?.blocker?.message ?? 'payment is not settled.'} Packing and shipment
                creation are refused by the server until it is resolved.
              </p>
            ) : (
              <FulfillmentStepper steps={steps} />
            )}
          </CardContent>
        </Card>

        <OrderTimelineCard events={timeline} />
      </div>
    </div>
  );
}
