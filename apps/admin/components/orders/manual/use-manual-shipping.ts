'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { ADMIN_LABELS, type ManualShipmentStatus } from '@repo/types';
import { getQueryErrorMessage } from '@/lib/api-client';
import { queryKeys } from '@/lib/query-keys';
import { manualShippingApi, manualShippingKeys, type ManualMutationResult, type ManualShippingView } from '@/lib/api/manual-shipping';

/**
 * The Shipping card's data: one query, and every mutation optimistic with
 * rollback. Success writes the server's refreshed view straight into the cache
 * and invalidates the order detail, list and overview so badges and counts move
 * too. Errors toast the exact server message (409s included).
 */
export function useManualShipping(orderId: string, enabled: boolean) {
  const qc = useQueryClient();
  const key = manualShippingKeys.view(orderId);

  const query = useQuery({
    queryKey: key,
    queryFn: () => manualShippingApi.get(orderId),
    enabled,
    staleTime: 15_000,
    retry: (count, err) => count < 1 && (err as { status?: number })?.status !== 404,
  });

  const settle = async (result?: ManualMutationResult) => {
    if (result?.manualShipment) qc.setQueryData(key, result.manualShipment);
    if (result?.warnings?.length) for (const w of result.warnings) toast.warning(w);
    await Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.orders.detail(orderId) }),
      qc.invalidateQueries({ queryKey: queryKeys.orders.all }),
      qc.invalidateQueries({ queryKey: key }),
    ]);
  };

  /** Optimistically shows the new status on the card; restored if the server refuses. */
  const optimistic = async (status: ManualShipmentStatus | null) => {
    await qc.cancelQueries({ queryKey: key });
    const previous = qc.getQueryData<ManualShippingView>(key);
    if (status && previous?.enabled && previous.shipment) {
      const next: Extract<ManualShippingView, { enabled: true }> = {
        ...previous,
        enabled: true,
        shipment: { ...previous.shipment, status, statusLabel: ADMIN_LABELS[status], primaryNext: null, secondaryNext: [], allowedNext: [] },
      };
      qc.setQueryData<ManualShippingView>(key, next);
    }
    return { previous };
  };

  const onError = (verb: string) => (err: unknown, _vars: unknown, ctx?: { previous?: ManualShippingView }) => {
    if (ctx?.previous) qc.setQueryData(key, ctx.previous);
    toast.error(`${verb} failed — ${getQueryErrorMessage(err)}`);
  };

  const record = useMutation({
    mutationFn: (v: { body: Parameters<typeof manualShippingApi.record>[1]; key: string }) => manualShippingApi.record(orderId, v.body, v.key),
    onMutate: (v) => optimistic(v.body.status as ManualShipmentStatus),
    onError: onError('Update'),
    onSuccess: async (r, v) => {
      await settle(r);
      toast.success(r.replayed ? 'Already saved' : `${ADMIN_LABELS[v.body.status as ManualShipmentStatus]} recorded`);
    },
  });

  const book = useMutation({
    mutationFn: (v: { body: Parameters<typeof manualShippingApi.book>[1]; key: string }) => manualShippingApi.book(orderId, v.body, v.key),
    onMutate: () => optimistic(null),
    onError: onError('Booking'),
    onSuccess: async (r) => {
      await settle(r);
      toast.success(r.replayed ? 'Already booked' : 'Booking recorded');
    },
  });

  const cancel = useMutation({
    mutationFn: (v: { reason: string; key: string }) =>
      manualShippingApi.cancel(orderId, { expectedShipmentStatus: 'BOOKED', cancelledOnPanel: true, reason: v.reason }, v.key),
    onMutate: () => optimistic('CANCELLED'),
    onError: onError('Cancel'),
    onSuccess: async (r) => {
      await settle(r);
      toast.success('Booking cancelled — the order is ready to book again');
    },
  });

  const undo = useMutation({
    mutationFn: (v: { eventId: string; key: string }) => manualShippingApi.undo(orderId, v.eventId, v.key),
    onMutate: () => optimistic(null),
    onError: onError('Undo'),
    onSuccess: async (r) => {
      await settle(r);
      toast.success('Update undone');
    },
  });

  const correct = useMutation({
    mutationFn: (v: { eventId: string; reason: string; key: string }) => manualShippingApi.correct(orderId, { eventId: v.eventId, reason: v.reason }, v.key),
    onMutate: () => optimistic(null),
    onError: onError('Correction'),
    onSuccess: async (r) => {
      await settle(r);
      toast.success('Correction recorded');
    },
  });

  return { query, record, book, cancel, undo, correct };
}
