import type { BookManualShipmentInput, CancelManualBookingInput, CorrectManualShipmentInput, EditManualBookingInput, ManualPartner, RecordManualEventInput } from '@repo/types';
import type { ManualShipmentStatus } from '@repo/types';
import { apiClient } from '../api-client';

/** Mirrors apps/api/src/modules/shipping/manual/manual-shipment-view.service.ts. */
export interface ManualShipmentEvent {
  id: string;
  status: ManualShipmentStatus | null;
  label: string;
  occurredAt: string;
  recordedAt: string;
  location: string | null;
  customerMessage: string | null;
  internalNote: string | null;
  ndrReason: string | null;
  notified: boolean;
  recordedBy: { id: string; name: string | null } | null;
  voided: boolean;
  correction: { correctsEventId: string | null; reason: string | null } | null;
}

export interface ManualShipment {
  id: string;
  status: ManualShipmentStatus;
  statusLabel: string;
  live: boolean;
  allowedNext: ManualShipmentStatus[];
  primaryNext: ManualShipmentStatus | null;
  secondaryNext: ManualShipmentStatus[];
  partner: { key: string | null; displayName: string | null; panelUrl: string | null };
  awb: string | null;
  trackingUrl: string | null;
  bookedAt: string;
  bookedBy: string | null;
  expectedPickupOn: string | null;
  expectedDeliveryOn: string | null;
  partnerReference: string | null;
  internalNote: string | null;
  costPaid: number | null;
  paymentMode: 'COD' | 'PREPAID' | string;
  codAmount: number;
  cancelReason: string | null;
  lastEventAt: string | null;
  events: ManualShipmentEvent[];
  documents: Array<{ id: string; type: string; format: string; sizeBytes: number; createdAt: string }>;
  undoableEventId: string | null;
  correctableEventId: string | null;
  canEditBooking: boolean;
}

export interface CopyPanel {
  customerName: string;
  phone: string;
  address: string;
  pincode: string;
  city: string;
  state: string;
  orderNumber: string;
  declaredValue: number;
  cod: { amount: number } | null;
}

export type ManualShippingView =
  | { enabled: false }
  | {
      enabled: true;
      order?: null;
      eligibility: { ok: true } | { ok: false; code: string; message: string };
      otherProviderLive: { provider: string; status: string } | null;
      hold: { id: string; reasonCode: string; customerMessage: string | null; internalNote: string | null; placedAt: string } | null;
      partners: ManualPartner[];
      copy: CopyPanel;
      shipment: ManualShipment | null;
    };

/** Every mutation answers with the refreshed admin order detail plus this. */
export interface ManualMutationResult {
  manualShipment: ManualShippingView;
  replayed: boolean;
  warnings: string[];
  status: string;
  [k: string]: unknown;
}

const unwrap = async <T>(p: Promise<{ data?: T | null }>) => (await p).data as T;
const keyed = (key: string) => ({ headers: { 'Idempotency-Key': key } });

/** A fresh request key; made when a dialog opens and reused for every retry of that one action. */
export function newIdempotencyKey(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `k-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export const manualShippingApi = {
  get: (orderId: string) => unwrap<ManualShippingView>(apiClient.get<ManualShippingView>(`/orders/${orderId}/manual-shipment`)),
  book: (orderId: string, body: BookManualShipmentInput, key: string) =>
    unwrap<ManualMutationResult>(apiClient.post<ManualMutationResult>(`/orders/${orderId}/manual-shipment`, body, keyed(key))),
  edit: (orderId: string, body: EditManualBookingInput, key: string) =>
    unwrap<ManualMutationResult>(apiClient.patch<ManualMutationResult>(`/orders/${orderId}/manual-shipment`, body, keyed(key))),
  record: (orderId: string, body: RecordManualEventInput, key: string) =>
    unwrap<ManualMutationResult>(apiClient.post<ManualMutationResult>(`/orders/${orderId}/manual-shipment/events`, body, keyed(key))),
  cancel: (orderId: string, body: CancelManualBookingInput, key: string) =>
    unwrap<ManualMutationResult>(apiClient.post<ManualMutationResult>(`/orders/${orderId}/manual-shipment/cancel`, body, keyed(key))),
  undo: (orderId: string, eventId: string, key: string) =>
    unwrap<ManualMutationResult>(apiClient.post<ManualMutationResult>(`/orders/${orderId}/manual-shipment/events/${eventId}/undo`, {}, keyed(key))),
  correct: (orderId: string, body: CorrectManualShipmentInput, key: string) =>
    unwrap<ManualMutationResult>(apiClient.post<ManualMutationResult>(`/orders/${orderId}/manual-shipment/corrections`, body, keyed(key))),
  partners: () => unwrap<ManualPartner[]>(apiClient.get<ManualPartner[]>('/settings/courier/manual-partners')),
  savePartners: (partners: ManualPartner[]) => unwrap<ManualPartner[]>(apiClient.put<ManualPartner[]>('/settings/courier/manual-partners', { partners })),
};

export const manualShippingKeys = {
  view: (orderId: string) => ['manual-shipping', orderId] as const,
  partners: ['manual-shipping', 'partners'] as const,
};
