'use client';

import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Package, Truck } from 'lucide-react';
import { ErrorState } from '@/components/error-state';
import { DetailCard } from '@/components/orders/order-detail-ui';
import { courierApi, type RateComparison } from '@/lib/api/courier';
import { getQueryErrorMessage } from '@/lib/api-client';
import { PackageEditor } from './PackageEditor';
import { RateComparison as Rates } from './RateComparison';
import { ShipmentCard } from './ShipmentCard';

export const courierKeys = {
  pkg: (orderId: string) => ['courier', 'package', orderId] as const,
  shipping: (orderId: string) => ['courier', 'shipping', orderId] as const,
  providers: () => ['courier', 'providers'] as const,
};

/**
 * Admin → Orders → Order details → Shipping.
 *
 *   1. Package   — enter / correct the real packed parcel (with safeguards)
 *   2. Rates     — compare every enabled courier, pick one, confirm
 *   3. Shipment  — label, print, tracking, cancel
 *
 * Everything runs through the backend; no courier credential or URL reaches the browser.
 */
export function CourierShippingPanel({ orderId, canEdit, shippable }: { orderId: string; canEdit: boolean; shippable: boolean }) {
  const qc = useQueryClient();
  const [comparison, setComparison] = useState<RateComparison | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);

  const pkg = useQuery({ queryKey: courierKeys.pkg(orderId), queryFn: () => courierApi.getPackage(orderId) });
  const providers = useQuery({ queryKey: courierKeys.providers(), queryFn: courierApi.providers, staleTime: 60_000 });
  const shipping = useQuery({ queryKey: courierKeys.shipping(orderId), queryFn: () => courierApi.orderShipping(orderId) });

  const refreshAll = async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: courierKeys.pkg(orderId) }),
      qc.invalidateQueries({ queryKey: courierKeys.shipping(orderId) }),
      qc.invalidateQueries({ queryKey: ['orders'] }),
      qc.invalidateQueries({ queryKey: ['shipping'] }),
    ]);
  };

  if (pkg.isError || shipping.isError) {
    return (
      <DetailCard id="courier-shipping" title="Shipping" icon={<Truck className="h-4 w-4" aria-hidden />}>
        <ErrorState
          error={pkg.error ?? shipping.error}
          message={getQueryErrorMessage(pkg.error ?? shipping.error)}
          onRetry={() => { void pkg.refetch(); void shipping.refetch(); }}
        />
      </DetailCard>
    );
  }
  if (pkg.isLoading || shipping.isLoading || !pkg.data || !shipping.data) {
    return (
      <DetailCard id="courier-shipping" title="Shipping" icon={<Truck className="h-4 w-4" aria-hidden />}>
        <div className="space-y-2" aria-busy="true" aria-label="Loading shipping">
          <div className="h-5 w-40 animate-pulse rounded bg-muted" />
          <div className="h-24 animate-pulse rounded bg-muted" />
        </div>
      </DetailCard>
    );
  }

  const active = shipping.data.active;
  const legacy = shipping.data.legacyShiprocket;

  return (
    <DetailCard id="courier-shipping" title="Shipping" icon={<Truck className="h-4 w-4" aria-hidden />} bodyClassName="space-y-6">
      {!shippable && !active && !legacy ? (
        <p className="rounded-md bg-muted p-3 text-sm text-muted-foreground">
          Shipping opens once the order is confirmed and packed. Until then you can still pre-enter the package below.
        </p>
      ) : null}

      <section aria-labelledby="courier-step-package" className="space-y-3">
        <h3 id="courier-step-package" className="flex items-center gap-2 text-sm font-semibold">
          <Package className="h-4 w-4 text-muted-foreground" aria-hidden /> 1 · Package
        </h3>
        <PackageEditor
          // Re-mount on a new saved revision so the form re-seeds from the server, not stale local state.
          key={`${pkg.data.saved?.revision ?? 0}-${pkg.data.locked ? 'L' : 'U'}`}
          orderId={orderId}
          state={pkg.data}
          providers={providers.data ?? []}
          canEdit={canEdit}
          onSaved={() => { setComparison(null); void refreshAll(); }}
          onCancelBooking={() => setCancelOpen(true)}
        />
      </section>

      {active ? (
        <section aria-labelledby="courier-step-shipment" className="space-y-3 border-t pt-4">
          <h3 id="courier-step-shipment" className="text-sm font-semibold">3 · Shipment</h3>
          <ShipmentCard shipment={active} canEdit={canEdit} cancelOpen={cancelOpen} onCancelOpenChange={setCancelOpen} onChanged={() => { setComparison(null); void refreshAll(); }} />
        </section>
      ) : legacy ? (
        <section className="space-y-2 border-t pt-4 text-sm">
          <h3 className="font-semibold">Shipment (Shiprocket)</h3>
          <p className="text-muted-foreground">
            Booked through the original Shiprocket flow{legacy.awbCode ? ` — AWB ${legacy.awbCode}` : ''}{legacy.courierName ? ` with ${legacy.courierName}` : ''}. Manage its label and tracking in the fulfilment steps above.
          </p>
        </section>
      ) : shippable ? (
        <section aria-labelledby="courier-step-rates" className="space-y-3 border-t pt-4">
          <h3 id="courier-step-rates" className="text-sm font-semibold">2 · Compare couriers &amp; book</h3>
          <Rates
            orderId={orderId}
            pkg={pkg.data}
            canBook={canEdit}
            comparison={comparison}
            onComparison={setComparison}
            onBooked={() => void refreshAll()}
          />
          {shipping.data.history.length ? (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">Earlier bookings on this order ({shipping.data.history.length})</summary>
              <ul className="mt-1 space-y-0.5">
                {shipping.data.history.map((h) => (
                  <li key={h.id}>{h.provider} · {h.status.toLowerCase()}{h.trackingId ? ` · ${h.trackingId}` : ''}{h.cancelReason ? ` — ${h.cancelReason}` : ''}</li>
                ))}
              </ul>
            </details>
          ) : null}
        </section>
      ) : null}
    </DetailCard>
  );
}
