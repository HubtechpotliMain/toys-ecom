import { z } from 'zod';

/**
 * Manual courier shipments (booked by hand on a partner's seller panel).
 *
 * These zod schemas mirror the API's class-validator DTOs so the admin forms
 * refuse exactly what the server refuses. The state machine itself lives in
 * @repo/utils (manual-shipment/machine); the API re-validates everything.
 */

export const MANUAL_SHIPMENT_STATUS_VALUES = [
  'BOOKED',
  'PICKED_UP',
  'IN_TRANSIT',
  'OUT_FOR_DELIVERY',
  'NDR',
  'DELIVERED',
  'RTO_INITIATED',
  'RTO_IN_TRANSIT',
  'RTO_DELIVERED',
  'CANCELLED',
] as const;
export type ManualShipmentStatusValue = (typeof MANUAL_SHIPMENT_STATUS_VALUES)[number];

/** Statuses an administrator records after the booking (BOOKED is the booking itself). */
export const MANUAL_EVENT_STATUS_VALUES = MANUAL_SHIPMENT_STATUS_VALUES.filter(
  (s): s is Exclude<ManualShipmentStatusValue, 'BOOKED' | 'CANCELLED'> => s !== 'BOOKED' && s !== 'CANCELLED',
);

export const NDR_REASON_VALUES = ['customer_unavailable', 'address_issue', 'refused', 'reschedule_requested', 'other'] as const;

const awb = z
  .string()
  .transform((v) => v.replace(/\s+/g, '').toUpperCase())
  .pipe(z.string().regex(/^[A-Z0-9-]{4,40}$/, 'AWB must be 4–40 letters, digits or hyphens'));
const httpsUrl = z
  .string()
  .max(500)
  .url()
  .refine((v) => v.startsWith('https://'), 'Use an https:// link');
const isoDateTime = z.string().datetime({ offset: true });
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');
const money = z.number().nonnegative().max(1_000_000).multipleOf(0.01);

export const manualEventSchema = z.object({
  status: z.enum(MANUAL_EVENT_STATUS_VALUES as unknown as [string, ...string[]]),
  occurredAt: isoDateTime,
  location: z.string().trim().max(120).optional(),
  customerMessage: z.string().trim().max(200).optional(),
  internalNote: z.string().trim().max(1000).optional(),
  notifyCustomer: z.boolean().optional(),
  ndrReason: z.enum(NDR_REASON_VALUES).optional(),
  deliveryConfirmed: z.boolean().optional(),
});
export type ManualEventInput = z.infer<typeof manualEventSchema>;

export const recordManualEventSchema = manualEventSchema.extend({
  /** Optimistic concurrency: the status the admin saw. */
  expectedShipmentStatus: z.enum(MANUAL_SHIPMENT_STATUS_VALUES),
});
export type RecordManualEventInput = z.infer<typeof recordManualEventSchema>;

export const bookManualShipmentSchema = z.object({
  partnerKey: z.string().trim().min(1).max(40),
  awb,
  trackingUrl: httpsUrl.optional(),
  bookedAt: isoDateTime,
  expectedDeliveryOn: isoDate.optional(),
  expectedPickupOn: isoDate.optional(),
  partnerReference: z.string().trim().max(120).optional(),
  costPaid: money.optional(),
  internalNote: z.string().trim().max(1000).optional(),
  /** Required when the order is not yet packed: staff confirmed every item went into the parcel. */
  itemsVerified: z.boolean().optional(),
  /** "Already shipped?" — later events recorded in the same submit, validated in order. */
  initialEvents: z.array(manualEventSchema).max(6).optional(),
  notifyCustomer: z.boolean().optional(),
});
export type BookManualShipmentInput = z.infer<typeof bookManualShipmentSchema>;

export const editManualBookingSchema = z.object({
  expectedShipmentStatus: z.enum(MANUAL_SHIPMENT_STATUS_VALUES),
  partnerKey: z.string().trim().min(1).max(40).optional(),
  awb: awb.optional(),
  trackingUrl: httpsUrl.nullable().optional(),
  bookedAt: isoDateTime.optional(),
  expectedDeliveryOn: isoDate.nullable().optional(),
  expectedPickupOn: isoDate.nullable().optional(),
  partnerReference: z.string().trim().max(120).nullable().optional(),
  costPaid: money.nullable().optional(),
  internalNote: z.string().trim().max(1000).nullable().optional(),
  /** Super-admin edits after pickup need a reason. */
  reason: z.string().trim().max(500).optional(),
});
export type EditManualBookingInput = z.infer<typeof editManualBookingSchema>;

export const cancelManualBookingSchema = z.object({
  expectedShipmentStatus: z.literal('BOOKED'),
  cancelledOnPanel: z.literal(true),
  reason: z.string().trim().min(3).max(500),
});
export type CancelManualBookingInput = z.infer<typeof cancelManualBookingSchema>;

export const correctManualShipmentSchema = z.object({
  /** The event being corrected (voided). */
  eventId: z.string().uuid(),
  reason: z.string().trim().min(10).max(500),
});
export type CorrectManualShipmentInput = z.infer<typeof correctManualShipmentSchema>;

export const manualPartnerSchema = z.object({
  key: z
    .string()
    .trim()
    .min(2)
    .max(40)
    .regex(/^[a-z0-9_]+$/, 'Lower-case letters, digits and underscores'),
  displayName: z.string().trim().min(2).max(80),
  panelUrl: httpsUrl.nullable().optional(),
  /** Must contain {awb}. Left empty unless verified to open a real tracking page. */
  trackingUrlTemplate: httpsUrl
    .refine((v) => v.includes('{awb}'), 'The template must contain {awb}')
    .nullable()
    .optional(),
  /** Advisory regex; a mismatch warns and never blocks. */
  awbHint: z.string().max(200).nullable().optional(),
  active: z.boolean(),
});
export type ManualPartner = z.infer<typeof manualPartnerSchema>;

export const manualPartnersSchema = z
  .array(manualPartnerSchema)
  .min(1)
  .max(40)
  .refine((list) => new Set(list.map((p) => p.key)).size === list.length, 'Partner keys must be unique');

/** Customer-safe shipment, shared by the order page, /track-order and the app. */
export interface CustomerShipmentEvent {
  status: string;
  label: string;
  message: string | null;
  location: string | null;
  occurredAt: string;
}

export interface CustomerShipment {
  courierName: string | null;
  trackingNumber: string | null;
  /** Same value as trackingNumber; kept for app versions already in the stores. */
  awbCode: string | null;
  trackingUrl: string | null;
  status: string;
  statusLabel: string;
  lastUpdatedAt: string | null;
  expectedDeliveryOn: string | null;
  /** Kept for old app versions; equals expectedDeliveryOn. */
  estimatedDelivery: string | null;
  events: CustomerShipmentEvent[];
}

export interface CustomerTracking {
  /** Index into the five customer steps. */
  stepIndex: number;
  step: string;
  exception: 'delivery_failed' | 'returning' | 'cancelled' | 'on_hold' | null;
  expectedDeliveryOn: string | null;
  /** Present while an order hold asks the customer to act. */
  actionNeeded: { message: string } | null;
  /** Customer-care contact for the "couldn't deliver" card. */
  support: { phoneDisplay: string; phoneTel: string; whatsapp: string | null } | null;
  /** True while the parcel is moving: clients poll more often. */
  live: boolean;
}
