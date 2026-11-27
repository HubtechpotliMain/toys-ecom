'use client';

import { use, useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { ArrowLeft, Truck } from 'lucide-react';
import { Button } from '@repo/ui/button';
import { ErrorState } from '@/components/error-state';
import { OrderPaymentCard } from '@/components/orders/order-payment-card';
import { OrderDetailHeader, OrderSectionNav, type ShipmentSummary } from '@/components/orders/order-detail-header';
import { OrderProgressTracker } from '@/components/orders/order-progress';
import { OrderCustomerCard } from '@/components/orders/order-customer-card';
import { OrderActionsCard } from '@/components/orders/order-actions-card';
import { DetailCard } from '@/components/orders/order-detail-ui';
import { OrderNextStep } from '@/components/orders/order-next-step';
import { OrderPackageCard, type PackageCardReadiness } from '@/components/orders/order-package-card';
import { CourierShippingPanel } from '@/components/orders/courier/CourierShippingPanel';
import { ManualShippingCard } from '@/components/orders/manual/manual-shipping-card';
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
    mutationFn: async ({ status, notes }: { status: string; notes: string }) => {
      await ordersApi.updateStatus(id, status as never, notes.trim() || undefined);
    },
    onSuccess: async () => {
      await invalidate();
      toast.success('Order status updated');
    },
    onError: (err: unknown) => toast.error(`Status update failed — ${getQueryErrorMessage(err)}`),
  });

  const cancelMutation = useMutation({
    mutationFn: async (reason: string) => {
      await ordersApi.cancel(id, reason);
    },
    onSuccess: async () => {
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

  const shipmentSummary: ShipmentSummary | null = ship
    ? {
        status: ship['status'] ? String(ship['status']) : null,
        awbCode: ship['awbCode'] ? String(ship['awbCode']) : null,
        courierName: ship['courierName'] ? String(ship['courierName']) : null,
        hasLabel: Boolean(ship['labelUrl']),
      }
    : null;

  return (
    <div className="min-w-0">
      <OrderDetailHeader
        order={order}
        shipment={shipmentSummary}
        invoiceLoading={invoiceLoading}
        onInvoice={() => void downloadInvoice()}
      />

      <div className="space-y-3">
        <OrderProgressTracker
          status={order.status}
          createdAt={order.createdAt}
          history={timeline}
          shipmentStatus={shipmentSummary?.status}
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
      </div>

      <OrderSectionNav />

      <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_340px] xl:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-3">
          <OrderItemsCard order={order} />

          <DetailCard id="fulfillment" title="Fulfillment & shipping" icon={<Truck className="h-4 w-4" aria-hidden />}>
            {fulfillmentBlocked ? (
              <p className="rounded-lg border border-dashed px-4 py-5 text-center text-sm text-muted-foreground">
                Fulfillment is blocked: {fulfillment?.blocker?.message ?? 'payment is not settled.'} Packing and shipment
                creation are refused by the server until it is resolved.
              </p>
            ) : (
              <>
                <p className="mb-3 text-xs text-muted-foreground">
                  Each stage runs once, in order. To reverse a shipped order, cancel it or open a return.
                </p>
                <FulfillmentStepper steps={steps} />
              </>
            )}
          </DetailCard>

          {/* Manual courier bookings: admin + super_admin only; renders nothing while the flag is off. */}
          {can('orders:manual_ship') ? (
            <ManualShippingCard
              orderId={id}
              orderStatus={order.status}
              items={(order.items ?? []).map((i) => ({ id: i.id, productName: i.productName, quantity: i.quantity }))}
              packageText={
                readiness?.package
                  ? `${(readiness.package.weightGrams / 1000).toFixed(2)} kg · ${readiness.package.lengthCm}×${readiness.package.widthCm}×${readiness.package.heightCm} cm`
                  : null
              }
            />
          ) : null}

          {!fulfillmentBlocked ? (
            <CourierShippingPanel
              orderId={id}
              canEdit={can('shipping:write')}
              shippable={['packed', 'ready_to_ship', 'processing', 'confirmed'].includes(order.status)}
            />
          ) : null}

          <OrderTimelineCard events={timeline} />
        </div>

        <aside className="min-w-0 space-y-3" aria-label="Order details">
          <OrderCustomerCard order={order} />

          <OrderPaymentCard
            order={order}
            canRecordCod={can('payments:write')}
            recordingCod={codCollectionMutation.isPending}
            onRecordCod={(input) => codCollectionMutation.mutateAsync(input)}
          />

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

          <OrderActionsCard
            order={order}
            blocked={fulfillmentBlocked}
            pending={transitionMutation.isPending}
            cancelling={cancelMutation.isPending}
            onTransition={(status, notes) => transitionMutation.mutateAsync({ status, notes })}
            onCancel={(reason) => cancelMutation.mutateAsync(reason)}
          />
        </aside>
      </div>
    </div>
  );
}
