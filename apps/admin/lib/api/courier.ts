import { getAdminApiBase } from '../api-base';
import { ApiError, apiClient } from '../api-client';
import { getAdminAccessToken } from '../auth-store';

/** Shapes returned by /admin/courier/*. Mirrors apps/api/src/modules/shipping/courier. */

export type WeightUnit = 'g' | 'kg';
export type LengthUnit = 'cm' | 'in';
export type PackageType = 'BOX' | 'POLY_MAILER' | 'ENVELOPE' | 'TUBE' | 'OTHER';

export interface PackageDraft {
  weight: number | string;
  weightUnit: WeightUnit;
  length: number | string;
  width: number | string;
  height: number | string;
  dimensionUnit: LengthUnit;
  packageType?: PackageType;
  material?: string | null;
  declaredValue?: number | string | null;
  contents?: string | null;
  fragile?: boolean;
  instructions?: string | null;
}

export interface SavedPackage {
  weightGrams: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
  packageType: PackageType;
  material: string | null;
  declaredValue: number | null;
  contents: string | null;
  fragile: boolean;
  instructions: string | null;
  entered?: Pick<PackageDraft, 'weight' | 'weightUnit' | 'length' | 'width' | 'height' | 'dimensionUnit'>;
}

export interface PackageTemplate {
  id: string;
  name: string;
  packageType: PackageType;
  material: string | null;
  lengthCm: string;
  widthCm: string;
  heightCm: string;
  tareGrams: number;
  active: boolean;
}

export interface PackageState {
  orderId: string;
  orderValue: number;
  saved: { packages: SavedPackage[]; packageHash: string; revision: number; updatedAt: string } | null;
  suggestion: { weightGrams: number; lengthCm: number; widthCm: number; heightCm: number; source: string } | null;
  catalogueEstimate: {
    weightGrams: number;
    lengthCm: number;
    widthCm: number;
    heightCm: number;
    itemsMissingWeight: string[];
    itemsMissingDimensions: string[];
  };
  revisions: Array<{ id: string; revision: number; reason: string | null; before: SavedPackage[] | null; after: SavedPackage[]; createdAt: string }>;
  templates: PackageTemplate[];
  locked: { code: string; message: string; provider: string; cancellable: boolean } | null;
}

export interface Chargeable {
  actualKg: number;
  volumetricKg: number;
  billableKg: number;
  chargeableKg: number;
  basis: 'actual' | 'volumetric';
  divisor: number;
  slabKg: number;
  rounding: string;
  verified: boolean;
  policySource: string;
  explanation: string;
  courierReportedKg: number | null;
}

export interface Rate {
  quoteId: string;
  provider: 'shiprocket' | 'amazon_shipping';
  providerName: string;
  courierId: string;
  courierName: string;
  serviceId: string | null;
  serviceName: string | null;
  baseCharge: number | null;
  fuelSurcharge: number | null;
  gst: number | null;
  codCharge: number | null;
  otherCharges: number | null;
  rtoCharge: number | null;
  totalCharge: number;
  totalIncludesGst: boolean | null;
  priceKind: 'QUOTED' | 'ESTIMATED_FINAL' | 'CONFIRMED_BOOKING' | 'INVOICED';
  estimatedDeliveryDate: string | null;
  deliveryDays: number | null;
  serviceable: boolean;
  pickupAvailable: boolean | null;
  codSupported: boolean | null;
  prepaidSupported: boolean | null;
  expiresAt: string | null;
  chargeable: Chargeable;
  warnings: string[];
  ineligibleReasons: string[];
}

export interface ProviderOutcome {
  provider: string;
  name: string;
  status: 'ok' | 'error' | 'skipped';
  message: string | null;
  code: string | null;
  durationMs: number;
  rateCount: number;
  ineligible: Array<{ courierName: string; serviceName: string; reasons: string[] }>;
}

export type RateSort = 'cheapest' | 'fastest' | 'provider' | 'delivery';

export interface RateComparison {
  orderId: string;
  fetchedAt: string;
  packageHash: string;
  isCod: boolean;
  codAmount: number;
  sort: RateSort;
  providers: ProviderOutcome[];
  rates: Rate[];
  savings: {
    cheapestQuoteId: string | null;
    fastestQuoteId: string | null;
    byQuote: Record<string, { vsNextCheapest: number | null; vsMostExpensive: number | null; vsCheapest: number }>;
  };
  allFailed: boolean;
  noProviders: boolean;
}

export interface ActiveShipment {
  id: string;
  provider: string;
  status: string;
  trackingId: string | null;
  carrierName: string | null;
  serviceName: string | null;
  providerShipmentId: string | null;
  paymentMode: 'COD' | 'PREPAID';
  codAmount: number | null;
  quotedTotal: number | null;
  confirmedTotal: number | null;
  invoicedTotal: number | null;
  package: SavedPackage;
  chargeable: Chargeable | null;
  uncertainReason: string | null;
  labelAvailable: boolean;
  labelUrl: string | null;
  trackingUrl: string | null;
  documents: Array<{ id: string; type: string; format: 'PDF' | 'PNG' | 'ZPL'; sizeBytes: number }>;
  events: Array<{ code: string; status: string | null; description: string | null; location: string | null; at: string }>;
  attempts: Array<{ outcome: string; message: string | null; at: string }>;
  cancellable: boolean;
  bookedAt: string;
  lastTrackedAt: string | null;
  trackingSyncError: string | null;
}

export interface OrderShipping {
  orderId: string;
  active: ActiveShipment | null;
  legacyShiprocket: { awbCode?: string; status?: string; courierName?: string; labelUrl?: string; trackingUrl?: string } | null;
  history: Array<{ id: string; provider: string; status: string; trackingId: string | null; cancelReason: string | null; at: string }>;
  warnings?: string[];
}

export interface ProviderStatus {
  provider: string;
  displayName: string;
  configured: boolean;
  enabled: boolean;
  environment: 'sandbox' | 'production' | null;
  verified: boolean;
  requiresVerification: boolean;
  blockers: string[];
  capabilities: {
    cod: boolean;
    prepaid: boolean;
    cancel: boolean;
    tracking: boolean;
    trackingPush: boolean;
    pickupScheduling: boolean;
    maxPackagesPerShipment: number;
    quoteTtlMinutes: number | null;
    labelFormats: string[];
  };
  weightPolicy: { volumetricDivisor: number; slabKg: number; rounding: string; verified: boolean; source: string };
}

export interface ShipmentRow {
  id: string;
  orderId: string;
  provider: string;
  status: string;
  trackingId: string | null;
  carrierName: string | null;
  serviceName: string | null;
  paymentMode: string;
  quotedTotal: string | null;
  confirmedTotal: string | null;
  invoicedTotal: string | null;
  createdAt: string;
}

export type BookInput = { quoteId: string; expectedTotal: number; labelPreference?: 'A4' | 'THERMAL_4X6' | 'ANY' };

const enc = encodeURIComponent;

type Opts = Parameters<typeof apiClient.get>[2];

/** apiClient resolves the { success, data } envelope; callers here only want `data`. */
const api = {
  get: async <T>(path: string, params?: Parameters<typeof apiClient.get>[1], opts?: Opts) => (await apiClient.get<T>(path, params, opts)).data as T,
  post: async <T>(path: string, body?: unknown, opts?: Opts) => (await apiClient.post<T>(path, body, opts)).data as T,
  put: async <T>(path: string, body?: unknown, opts?: Opts) => (await apiClient.put<T>(path, body, opts)).data as T,
  patch: async <T>(path: string, body?: unknown, opts?: Opts) => (await apiClient.patch<T>(path, body, opts)).data as T,
};

export const courierApi = {
  providers: () => api.get<ProviderStatus[]>('/admin/courier/providers'),
  testProvider: (key: string, probe?: { pincode: string; city: string; state: string }) =>
    api.post<{ ok: boolean; verified: boolean; message: string; provider: ProviderStatus }>(`/admin/courier/providers/${enc(key)}/test`, probe ?? {}),
  setEnabled: (key: string, enabled: boolean) => api.patch<ProviderStatus>(`/admin/courier/providers/${enc(key)}/enabled`, { enabled }),
  setPolicy: (key: string, body: { volumetricDivisor?: number | null; weightSlabGrams?: number | null; weightRounding?: string | null }) =>
    api.patch<ProviderStatus>(`/admin/courier/providers/${enc(key)}/policy`, body),

  getPackage: (orderId: string) => api.get<PackageState>(`/admin/courier/orders/${orderId}/package`),
  savePackage: (orderId: string, body: { packages: PackageDraft[]; reason?: string; acknowledgedWarnings?: string[] }) =>
    api.put<PackageState & { changed: boolean }>(`/admin/courier/orders/${orderId}/package`, body),
  templates: () => api.get<PackageTemplate[]>('/admin/courier/package-templates'),
  createTemplate: (body: { name: string; packageType?: string; material?: string; lengthCm: number; widthCm: number; heightCm: number; tareGrams?: number }) =>
    api.post<PackageTemplate>('/admin/courier/package-templates', body),
  setTemplateActive: (id: string, enabled: boolean) => api.patch<PackageTemplate>(`/admin/courier/package-templates/${id}/active`, { enabled }),

  compare: (orderId: string, sort: RateSort = 'cheapest') => api.post<RateComparison>(`/admin/courier/orders/${orderId}/rates`, { sort }, { timeoutMs: 60_000 }),
  book: (orderId: string, body: BookInput) => api.post<OrderShipping>(`/admin/courier/orders/${orderId}/book`, body, { timeoutMs: 60_000 }),
  orderShipping: (orderId: string) => api.get<OrderShipping>(`/admin/courier/orders/${orderId}/shipping`),

  shipments: (params?: { provider?: string; status?: string; limit?: number; offset?: number }) =>
    api.get<ShipmentRow[]>('/admin/courier/shipments', params as Record<string, string | number | undefined>),
  uncertain: () => api.get<ShipmentRow[]>('/admin/courier/shipments/uncertain'),
  cancel: (id: string, reason: string) => api.post<OrderShipping>(`/admin/courier/shipments/${id}/cancel`, { reason }),
  resolve: (id: string, body: { action: 'RELEASE' | 'ATTACH'; reason: string; providerShipmentId?: string; trackingId?: string }) =>
    api.post<OrderShipping>(`/admin/courier/shipments/${id}/resolve`, body),
  sync: (id: string) => api.post<{ changed: boolean; status: string; newEvents: number }>(`/admin/courier/shipments/${id}/sync`, {}),
  syncAll: () => api.post<{ polled: number; updated: number; failed: number; skipped?: string }>('/admin/courier/tracking/sync-all', {}),
  recordInvoice: (id: string, body: { invoicedTotal: number; billedWeightGrams?: number; note?: string }) =>
    api.patch<unknown>(`/admin/courier/shipments/${id}/invoice`, body),
  analytics: (params?: { from?: string; to?: string }) => api.get<Analytics>('/admin/courier/analytics', params),
  reconciliation: () => api.get<ReconciliationRow[]>('/admin/courier/reconciliation'),

  /** Raw label bytes (PDF / PNG / ZPL). Not JSON, so it bypasses apiClient like the invoice download does. */
  label: (shipmentId: string, format?: 'PDF' | 'PNG' | 'ZPL') =>
    fetchBinary(`/admin/courier/shipments/${shipmentId}/label${format ? `?format=${format}` : ''}`, { method: 'GET' }),
  bulkLabels: async (shipmentIds: string[]) => {
    const res = await fetchBinaryRaw('/admin/courier/labels/bulk', { method: 'POST', body: JSON.stringify({ shipmentIds }), json: true });
    const skipped = JSON.parse(decodeURIComponent(res.headers.get('X-Skipped') ?? '[]')) as Array<{ shipmentId: string; label: string; reason: string }>;
    return { blob: await res.blob(), skipped };
  },
};

export interface Analytics {
  range: { from: string; to: string };
  totalShipments: number;
  cancelled: number;
  averageCost: number | null;
  costBasis: { invoiced: number; confirmedAtBooking: number; quotedOnly: number };
  byProvider: Array<{ key: string; count: number; averageCost: number | null }>;
  byCourier: Array<{ key: string; count: number; averageCost: number | null }>;
  byPaymentMode: Array<{ key: string; count: number; averageCost: number | null }>;
  byDestinationState: Array<{ key: string; count: number; averageCost: number | null }>;
  byWeightSlab: Array<{ key: string; count: number; averageCost: number | null }>;
  rtoPercent: number | null;
  deliverySuccessPercent: number | null;
  averageDeliveryDays: number | null;
  estimatedSavings: { total: number; shipmentsCompared: number; isEstimate: true };
}

export interface ReconciliationRow {
  shipment: { id: string; orderId: string; provider: string; carrierName: string | null; trackingId: string | null; status: string };
  expected: number | null;
  invoiced: number | null;
  difference: number | null;
  flags: Array<{ kind: string; detail: string }>;
}

async function fetchBinaryRaw(path: string, init: { method: 'GET' | 'POST'; body?: string; json?: boolean }): Promise<Response> {
  const token = getAdminAccessToken();
  const headers: Record<string, string> = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (init.json) headers['Content-Type'] = 'application/json';
  const res = await fetch(`${getAdminApiBase()}${path}`, { method: init.method, body: init.body, headers, credentials: 'include' });
  if (!res.ok) {
    // Errors are still the JSON envelope; surface the API's own message.
    const j = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; meta?: Record<string, unknown> } } | null;
    throw new ApiError(j?.error?.message ?? 'Label request failed', j?.error?.code ?? 'LABEL_REQUEST_FAILED', res.status, undefined, j?.error?.meta);
  }
  return res;
}

async function fetchBinary(path: string, init: { method: 'GET' }): Promise<{ blob: Blob; format: 'PDF' | 'PNG' | 'ZPL'; filename: string; source: string }> {
  const res = await fetchBinaryRaw(path, init);
  const type = res.headers.get('Content-Type') ?? '';
  const format = type.includes('pdf') ? 'PDF' : type.includes('png') ? 'PNG' : 'ZPL';
  const filename = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `label.${format.toLowerCase()}`;
  return { blob: await res.blob(), format, filename, source: res.headers.get('X-Label-Source') ?? 'stored' };
}
