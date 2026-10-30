import type { ChargeableBreakdown, NormalizedPackage, WeightPolicy } from './package-engine';

/**
 * The provider-independent shipping contract.
 *
 * A provider declares what it can do in {@link ProviderCapabilities}; callers
 * check the capability instead of assuming, and optional methods are only ever
 * invoked when the matching capability is true. New couriers implement this
 * interface and register themselves — nothing in the booking, comparison or
 * tracking services names a specific courier.
 */

export type ProviderKey = 'shiprocket' | 'amazon_shipping';

export interface ProviderCapabilities {
  rates: boolean;
  booking: boolean;
  /** Label comes back from the booking call itself (Amazon) rather than a follow-up (Shiprocket). */
  labelOnBooking: boolean;
  labelFormats: Array<'PDF' | 'PNG' | 'ZPL'>;
  tracking: boolean;
  /** Courier pushes events to us. False means we poll. */
  trackingPush: boolean;
  cancel: boolean;
  pickupScheduling: boolean;
  cod: boolean;
  prepaid: boolean;
  /** A parcel count above this is ineligible for the provider, not silently truncated. */
  maxPackagesPerShipment: number;
  /** Quote can be rejected after this long, so the UI must not offer it. */
  quoteTtlMinutes: number | null;
  /** The provider can cancel a booking so a wrongly measured parcel can be re-booked. */
  rebookAfterCancel: boolean;
}

export interface ProviderAddress {
  name: string;
  line1: string;
  line2?: string;
  city: string;
  state: string;
  postalCode: string;
  countryCode: string;
  phone?: string;
  email?: string;
  companyName?: string;
}

export interface ShipmentItem {
  name: string;
  sku?: string | null;
  quantity: number;
  unitPrice: number;
  weightGrams?: number | null;
}

export interface ShipmentInput {
  orderId: string;
  orderNumber: string;
  isCod: boolean;
  /** What the courier must collect. 0 for prepaid — never inferred from the order total. */
  codAmount: number;
  orderValue: number;
  currency: 'INR';
  from: ProviderAddress;
  to: ProviderAddress;
  packages: NormalizedPackage[];
  items: ShipmentItem[];
  /** Seller GSTIN, for providers that take a tax registration. */
  sellerGstin?: string | null;
}

export type PriceKind = 'QUOTED' | 'ESTIMATED_FINAL' | 'CONFIRMED_BOOKING' | 'INVOICED';

export interface ShippingRate {
  /** Stable id of the persisted quote row; what the admin books against. */
  quoteId: string;
  provider: ProviderKey;
  providerName: string;
  courierId: string;
  courierName: string;
  serviceId: string | null;
  serviceName: string | null;
  currency: 'INR';
  baseCharge: number | null;
  fuelSurcharge: number | null;
  gst: number | null;
  codCharge: number | null;
  otherCharges: number | null;
  rtoCharge: number | null;
  /** The provider's own total. Never recomputed from the parts. */
  totalCharge: number;
  /** null = provider does not say; GST is then NOT added on top. */
  totalIncludesGst: boolean | null;
  priceKind: PriceKind;
  estimatedDeliveryDate: string | null;
  deliveryDays: number | null;
  pickupDate: string | null;
  serviceable: boolean;
  pickupAvailable: boolean | null;
  codSupported: boolean | null;
  prepaidSupported: boolean | null;
  /** ISO timestamp after which the quote must not be offered or booked. */
  expiresAt: string | null;
  chargeable: ChargeableBreakdown;
  warnings: string[];
  /** Why it cannot be booked, when it cannot. Ineligible rates are shown, greyed. */
  ineligibleReasons: string[];
}

/** A rate as a provider returns it — before we persist it and mint a `quoteId`. */
export type ProviderRate = Omit<ShippingRate, 'quoteId'> & {
  /** Provider handle shared by every rate of one fetch (Amazon requestToken). */
  providerRequestRef: string | null;
  /** This rate's own id at the provider (Amazon rateId; Shiprocket courier_company_id). */
  providerRateRef: string | null;
  /** The provider's untouched answer for this rate. */
  rawRate: unknown;
};

export interface RateFetchResult {
  rates: ProviderRate[];
  /** Services the provider listed but refused, with its reasons. Shown, never booked. */
  ineligible: Array<{ courierName: string; serviceName: string; reasons: string[] }>;
  raw: unknown;
}

export interface BookingOutcome {
  providerShipmentId: string;
  trackingId: string | null;
  carrierId: string | null;
  carrierName: string | null;
  confirmedTotal: number | null;
  documents: Array<{ type: 'LABEL' | 'PACKSLIP' | 'RECEIPT' | 'CUSTOM_FORM'; format: 'PDF' | 'PNG' | 'ZPL'; content: Buffer }>;
  raw: unknown;
}

export interface TrackingSnapshot {
  trackingId: string;
  events: Array<{
    providerCode: string;
    description: string | null;
    occurredAt: Date;
    location: string | null;
    raw: unknown;
  }>;
  summaryStatus: string | null;
  promisedDeliveryDate: string | null;
  raw: unknown;
}

export interface ProviderStatus {
  provider: ProviderKey;
  displayName: string;
  /** Credentials present in the environment. */
  configured: boolean;
  /** Switched on by an admin. Off by default for providers that need onboarding. */
  enabled: boolean;
  environment: 'sandbox' | 'production' | null;
  /** Operational only after a real successful API call — never inferred. */
  verified: boolean;
  /** True for providers that must be verified before they may quote or book (new integrations). */
  requiresVerification: boolean;
  blockers: string[];
  capabilities: ProviderCapabilities;
  weightPolicy: WeightPolicy;
}

export interface ShippingProvider {
  readonly key: ProviderKey;
  readonly displayName: string;
  readonly capabilities: ProviderCapabilities;
  describe(): Promise<ProviderStatus>;
  getRates(input: ShipmentInput): Promise<RateFetchResult>;
  /** Present only when `capabilities.booking`. */
  book?(input: ShipmentInput, rate: ShippingRate, ctx: BookingContext): Promise<BookingOutcome>;
  /** Present only when `capabilities.tracking`. */
  track?(ref: { trackingId: string; carrierId: string | null }): Promise<TrackingSnapshot>;
  /** Present only when `capabilities.cancel`. */
  cancel?(ref: { providerShipmentId: string }): Promise<void>;
  /**
   * Credentials round-trip. With a probe shipment it also makes a real rates
   * call, which is the only thing that may mark the provider `verified` —
   * a valid login alone does not prove the Shipping API role is granted.
   */
  testConnection?(probe?: ShipmentInput): Promise<{ ok: boolean; verified: boolean; message: string }>;
}

export interface BookingContext {
  /** Stored provider handle from the quote (requestToken / rateId). */
  providerRequestRef: string | null;
  providerRateRef: string | null;
  /** The provider's own answer for the chosen rate, kept when the quote was saved. */
  rawRate: unknown;
  labelPreference: 'A4' | 'THERMAL_4X6' | 'ANY';
  idempotencyKey: string;
}

/** Raised when a call may have reached the courier but its outcome is unknown. */
export class OutcomeUncertainError extends Error {
  constructor(message: string, override readonly cause?: unknown) {
    super(message);
    this.name = 'OutcomeUncertainError';
  }
}

/** A definite rejection from the courier; nothing was created. */
export class ProviderRejectedError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'ProviderRejectedError';
  }
}
