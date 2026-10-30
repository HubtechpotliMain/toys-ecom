import { createHash } from 'crypto';
import { computeChargeable, type WeightPolicy } from '../package-engine';
import { mapAmazonEvent } from '../courier-status';
import type { ProviderAddress, ShipmentInput, ShippingRate, TrackingSnapshot } from '../provider.types';

/**
 * Amazon Shipping API v2 ↔ our normalized shapes.
 *
 * Every field name here is taken from Amazon's published v2 model
 * (developer-docs.shipping.amazon.com). Where the model is silent — the rate
 * item ids, the COD value-added-service id, the full event-code enum — this
 * module does not guess: it classifies defensively, keeps the raw value, and
 * says so in `warnings`. See docs/shipping/AMAZON_SHIPPING_API_RESEARCH.md.
 */

/** Amazon: "Purchase must be completed within 10 minutes of rate creation". */
export const AMAZON_QUOTE_TTL_MINUTES = 10;

/**
 * Unverified assumption: Amazon publishes no India divisor/slab in the pages we
 * could read. 5000 and a 0.5 kg slab are the common Indian convention and the
 * same figures the Shiprocket path uses; the rate's own `billedWeight` always
 * overrides what we display.
 */
export const AMAZON_DEFAULT_WEIGHT_POLICY: WeightPolicy = {
  volumetricDivisor: 5000,
  slabKg: 0.5,
  rounding: 'CEIL_TO_SLAB',
  verified: false,
  source: 'Assumed (not published by Amazon for India) — set a verified divisor in Shipping → Providers',
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const clip = (s: string | undefined, max: number) => (s ?? '').trim().slice(0, max);

/** Amazon address lines cap at 60 chars each; spill long lines across line 2 and 3 on word boundaries. */
export function splitAddressLines(raw: string, line2?: string): [string, string | undefined, string | undefined] {
  const words = [raw, line2].filter(Boolean).join(', ').replace(/\s+/g, ' ').trim().split(' ');
  const lines: string[] = [''];
  for (const w of words) {
    const cur = lines[lines.length - 1];
    if ((cur ? `${cur} ${w}` : w).length <= 60) lines[lines.length - 1] = cur ? `${cur} ${w}` : w;
    else if (lines.length < 3) lines.push(w.slice(0, 60));
    else lines[2] = clip(`${lines[2]} ${w}`, 60);
  }
  return [lines[0] || '-', lines[1], lines[2]];
}

export function toAmazonAddress(a: ProviderAddress) {
  const [addressLine1, addressLine2, addressLine3] = splitAddressLines(a.line1, a.line2);
  return {
    name: clip(a.name, 50) || '-',
    addressLine1,
    ...(addressLine2 ? { addressLine2 } : {}),
    ...(addressLine3 ? { addressLine3 } : {}),
    ...(a.companyName ? { companyName: clip(a.companyName, 50) } : {}),
    city: clip(a.city, 50),
    stateOrRegion: clip(a.state, 50),
    postalCode: clip(a.postalCode, 12),
    countryCode: (a.countryCode || 'IN').toUpperCase().slice(0, 2),
    ...(a.email ? { email: clip(a.email, 64) } : {}),
    ...(a.phone ? { phoneNumber: clip(a.phone, 20) } : {}),
  };
}

/** Hard facts Amazon needs that we can verify before spending an API call. */
export function preflightProblems(input: ShipmentInput): string[] {
  const problems: string[] = [];
  if (input.packages.length !== 1) {
    problems.push('Amazon Shipping accepts exactly one package per shipment; split multi-package orders into separate shipments.');
  }
  for (const [side, a] of [['pickup', input.from], ['delivery', input.to]] as const) {
    if (!/^\d{6}$/.test(a.postalCode)) problems.push(`The ${side} PIN code "${a.postalCode}" is not a valid 6-digit PIN.`);
    if (!a.line1.trim()) problems.push(`The ${side} address has no street line.`);
    if (!a.city.trim() || !a.state.trim()) problems.push(`The ${side} address needs a city and state.`);
    if (!a.phone?.trim()) problems.push(`The ${side} address needs a phone number.`);
  }
  if (input.isCod && !(input.codAmount > 0)) problems.push('COD shipment has no amount to collect.');
  if (!input.isCod && input.codAmount !== 0) problems.push('A prepaid shipment must not carry a COD amount.');
  return problems;
}

export function buildRatesRequest(input: ShipmentInput, shipDate?: Date) {
  const pkg = input.packages[0];
  if (!pkg) throw new Error('buildRatesRequest needs exactly one package (see preflightProblems).');
  const insured = round2(pkg.declaredValue ?? input.orderValue);
  const gstin = input.sellerGstin?.trim();
  return {
    channelDetails: { channelType: 'EXTERNAL' },
    shipFrom: toAmazonAddress(input.from),
    shipTo: toAmazonAddress(input.to),
    ...(shipDate ? { shipDate: shipDate.toISOString() } : {}),
    packages: [
      {
        packageClientReferenceId: `${input.orderNumber}-1`.slice(0, 40),
        dimensions: { length: pkg.lengthCm, width: pkg.widthCm, height: pkg.heightCm, unit: 'CENTIMETER' },
        weight: { value: pkg.weightGrams, unit: 'GRAM' },
        insuredValue: { value: insured, unit: 'INR' },
        items: input.items.map((i) => ({
          quantity: i.quantity,
          description: clip(i.name, 100),
          itemValue: { value: round2(i.unitPrice), unit: 'INR' },
          ...(i.sku ? { itemIdentifier: clip(i.sku, 60) } : {}),
          ...(i.weightGrams ? { weight: { value: i.weightGrams, unit: 'GRAM' } } : {}),
        })),
      },
    ],
    // COD is requested on the rate call so Amazon prices (and filters out
    // services that cannot do) COD. A prepaid order omits the key entirely.
    ...(input.isCod ? { valueAddedServices: { collectOnDelivery: { amount: { value: round2(input.codAmount), unit: 'INR' } } } } : {}),
    ...(gstin ? { taxDetails: [{ taxType: 'GST', taxRegistrationNumber: gstin }] } : {}),
  };
}

type Money = { value?: number | string; unit?: string } | undefined;
const amount = (m: Money): number | null => {
  if (!m || m.value === undefined || m.value === null) return null;
  const n = Number(m.value);
  return Number.isFinite(n) ? round2(n) : null;
};

interface AmazonRateItem {
  rateItemID?: string;
  rateItemType?: string;
  rateItemCharge?: Money;
  rateItemNameLocalization?: string;
}

interface AmazonDocSpec {
  format?: 'PDF' | 'PNG' | 'ZPL';
  size?: { length?: number; width?: number; unit?: string };
  printOptions?: Array<{
    supportedDPIs?: number[];
    supportedPageLayouts?: string[];
    supportedFileJoiningOptions?: boolean[];
  }>;
}

export interface AmazonRate {
  rateId?: string;
  carrierId?: string;
  carrierName?: string;
  serviceId?: string;
  serviceName?: string;
  billedWeight?: { value?: number; unit?: string };
  totalCharge?: Money;
  totalChargeWithAdjustments?: Money;
  promise?: { deliveryWindow?: { start?: string; end?: string }; pickupWindow?: { start?: string; end?: string } };
  requiresAdditionalInputs?: boolean;
  paymentType?: string;
  supportedDocumentSpecifications?: AmazonDocSpec[];
  availableValueAddedServiceGroups?: Array<{
    groupId?: string;
    isRequired?: boolean;
    valueAddedServices?: Array<{ id?: string; name?: string; cost?: Money }>;
  }>;
  rateItemList?: AmazonRateItem[];
  adjustmentItemList?: AmazonRateItem[];
}

/**
 * Splits Amazon's rate items into the buckets the admin sees.
 *
 * Amazon's docs show `rateItemID` / `rateItemType` (MANDATORY | INCLUDED |
 * OPTIONAL) but no id catalogue. Classification therefore reads the id and
 * localized name; anything unrecognised lands in `other` instead of being
 * dropped or mislabelled. Only MANDATORY items are charges — INCLUDED items are
 * already inside the total, OPTIONAL ones are not bought.
 */
export function classifyRateItems(items: AmazonRateItem[] | undefined) {
  const out = { base: 0, fuel: 0, gst: 0, cod: 0, other: 0, seen: false };
  for (const it of items ?? []) {
    if ((it.rateItemType ?? '').toUpperCase() !== 'MANDATORY') continue;
    const v = amount(it.rateItemCharge);
    if (v === null) continue;
    out.seen = true;
    const key = `${it.rateItemID ?? ''} ${it.rateItemNameLocalization ?? ''}`.toLowerCase();
    if (/fuel/.test(key)) out.fuel += v;
    else if (/\b(gst|igst|cgst|sgst|tax)\b/.test(key)) out.gst += v;
    else if (/cod|collect.?on.?delivery|cash/.test(key)) out.cod += v;
    else if (/base|freight|shipping|transport|weight/.test(key)) out.base += v;
    else out.other += v;
  }
  return out;
}

export interface ParsedRates {
  requestToken: string | null;
  rates: Array<{ rate: Omit<ShippingRate, 'quoteId'>; amazon: AmazonRate }>;
  ineligible: Array<{ courierName: string; serviceName: string; reasons: string[] }>;
}

export function parseRatesResponse(
  body: unknown,
  input: ShipmentInput,
  policy: WeightPolicy,
  now: Date = new Date(),
): ParsedRates {
  const payload = ((body as { payload?: unknown })?.payload ?? body ?? {}) as {
    requestToken?: string;
    rates?: AmazonRate[];
    ineligibleRates?: Array<{
      carrierName?: string;
      serviceName?: string;
      ineligibilityReasons?: Array<{ code?: string; message?: string }>;
    }>;
  };
  const expiresAt = new Date(now.getTime() + AMAZON_QUOTE_TTL_MINUTES * 60_000).toISOString();

  const rates = (payload.rates ?? []).map((a) => {
    const total = amount(a.totalChargeWithAdjustments) ?? amount(a.totalCharge) ?? 0;
    const parts = classifyRateItems(a.rateItemList);
    const billedKg =
      a.billedWeight?.value !== undefined
        ? (a.billedWeight.unit ?? 'GRAM').toUpperCase().startsWith('K')
          ? Number(a.billedWeight.value)
          : Number(a.billedWeight.value) / 1000
        : null;
    const warnings: string[] = [];
    if (a.requiresAdditionalInputs) {
      warnings.push('Amazon needs additional inputs for this service (not supported yet) — it cannot be booked here.');
    }
    if (input.isCod && !findCodService(a)) {
      warnings.push('Amazon did not list a COD value-added-service id for this rate; verify COD collection in the sandbox before relying on it.');
    }
    if (!parts.seen) warnings.push('Amazon returned no itemised charges; only the total is shown.');
    const requiredGroups = (a.availableValueAddedServiceGroups ?? []).filter((g) => g.isRequired);
    const unmet = requiredGroups.filter((g) => !(g.valueAddedServices ?? []).some((s) => /cod|collect/i.test(`${s.id} ${s.name}`)));
    if (unmet.length) warnings.push('This service has a required add-on that must be selected at booking.');

    const end = a.promise?.deliveryWindow?.end ?? a.promise?.deliveryWindow?.start ?? null;
    const endMs = end ? Date.parse(end) : NaN;
    const reasons: string[] = [];
    if (a.requiresAdditionalInputs) reasons.push('Requires additional inputs that this system does not collect yet.');
    if (!a.rateId) reasons.push('Amazon returned no rate id.');
    if (a.paymentType && input.isCod && !/cod|collect/i.test(a.paymentType) && /prepaid/i.test(a.paymentType)) {
      reasons.push('This rate is prepaid-only.');
    }

    const rate: Omit<ShippingRate, 'quoteId'> = {
      provider: 'amazon_shipping',
      providerName: 'Amazon Shipping',
      courierId: a.carrierId ?? 'ATS',
      courierName: a.carrierName ?? 'Amazon Shipping',
      serviceId: a.serviceId ?? null,
      serviceName: a.serviceName ?? null,
      currency: 'INR',
      baseCharge: parts.seen ? round2(parts.base) : null,
      fuelSurcharge: parts.seen ? round2(parts.fuel) : null,
      gst: parts.seen && parts.gst > 0 ? round2(parts.gst) : null,
      codCharge: parts.seen && input.isCod ? round2(parts.cod) : null,
      otherCharges: parts.seen ? round2(parts.other) : null,
      rtoCharge: null,
      totalCharge: total,
      // Amazon does not state whether its total includes GST: never add it on top.
      totalIncludesGst: null,
      priceKind: 'QUOTED',
      estimatedDeliveryDate: Number.isFinite(endMs) ? new Date(endMs).toISOString() : null,
      deliveryDays: Number.isFinite(endMs) ? Math.max(0, Math.ceil((endMs - now.getTime()) / 86_400_000)) : null,
      pickupDate: a.promise?.pickupWindow?.start ?? null,
      serviceable: true,
      pickupAvailable: a.promise?.pickupWindow ? true : null,
      codSupported: input.isCod ? true : null,
      prepaidSupported: input.isCod ? null : true,
      expiresAt,
      chargeable: computeChargeable(input.packages, policy, billedKg),
      warnings,
      ineligibleReasons: reasons,
    };
    return { rate, amazon: a };
  });

  const ineligible = (payload.ineligibleRates ?? []).map((r) => ({
    courierName: r.carrierName ?? 'Amazon Shipping',
    serviceName: r.serviceName ?? '',
    reasons: (r.ineligibilityReasons ?? []).map((x) => x.message ?? x.code ?? 'Not eligible'),
  }));

  return { requestToken: payload.requestToken ?? null, rates, ineligible };
}

/** The COD value-added service Amazon offers on this rate, if it names one. */
export function findCodService(a: AmazonRate): { id: string } | null {
  for (const g of a.availableValueAddedServiceGroups ?? []) {
    for (const s of g.valueAddedServices ?? []) {
      if (s.id && /cod|collect.?on.?delivery|cash/i.test(`${s.id} ${s.name ?? ''}`)) return { id: s.id };
    }
  }
  return null;
}

export type LabelPreference = 'A4' | 'THERMAL_4X6' | 'ANY';

const toInches = (v: number, unit?: string) => ((unit ?? 'INCH').toUpperCase().startsWith('C') ? v / 2.54 : v);

/**
 * Picks the label specification to request, from what THIS rate supports.
 * Amazon rejects a purchase whose specification is not one of the rate's, so we
 * never invent one. Preference order: size (A4 / 4×6), then PDF > PNG > ZPL.
 */
export function chooseDocumentSpecification(specs: AmazonDocSpec[] | undefined, pref: LabelPreference = 'ANY') {
  const list = (specs ?? []).filter((s) => s.format && s.size?.length && s.size?.width);
  if (!list.length) return null;
  const rankFormat = (f?: string) => ({ PDF: 0, PNG: 1, ZPL: 2 }[f as 'PDF'] ?? 3);
  const sizeScore = (s: AmazonDocSpec) => {
    const long = Math.max(toInches(s.size!.length!, s.size!.unit), toInches(s.size!.width!, s.size!.unit));
    const short = Math.min(toInches(s.size!.length!, s.size!.unit), toInches(s.size!.width!, s.size!.unit));
    const is4x6 = Math.abs(long - 6) < 0.3 && Math.abs(short - 4) < 0.3;
    const isA4 = Math.abs(long - 11.69) < 0.4 && Math.abs(short - 8.27) < 0.4;
    if (pref === 'THERMAL_4X6') return is4x6 ? 0 : 1;
    if (pref === 'A4') return isA4 ? 0 : 1;
    return 0;
  };
  const best = [...list].sort((a, b) => sizeScore(a) - sizeScore(b) || rankFormat(a.format) - rankFormat(b.format))[0];
  if (!best) return null;
  const opt = best.printOptions?.[0];
  return {
    format: best.format as 'PDF' | 'PNG' | 'ZPL',
    size: { length: best.size!.length!, width: best.size!.width!, unit: best.size!.unit ?? 'INCH' },
    // PDF/PNG report a null DPI and Amazon says to omit it; only ZPL carries one.
    ...(best.format === 'ZPL' && opt?.supportedDPIs?.[0] ? { dpi: opt.supportedDPIs[0] } : {}),
    ...(opt?.supportedPageLayouts?.[0] ? { pageLayout: opt.supportedPageLayouts[0] } : {}),
    needFileJoining: false,
    requestedDocumentTypes: ['LABEL'] as const,
  };
}

export function buildPurchaseRequest(args: {
  requestToken: string;
  rateId: string;
  amazonRate: AmazonRate;
  isCod: boolean;
  preference: LabelPreference;
}) {
  const spec = chooseDocumentSpecification(args.amazonRate.supportedDocumentSpecifications, args.preference);
  if (!spec) return null;
  const cod = args.isCod ? findCodService(args.amazonRate) : null;
  return {
    requestToken: args.requestToken,
    rateId: args.rateId,
    requestedDocumentSpecification: { ...spec, requestedDocumentTypes: [...spec.requestedDocumentTypes] },
    ...(cod ? { requestedValueAddedServices: [{ id: cod.id }] } : {}),
  };
}

export interface ParsedPurchase {
  shipmentId: string;
  trackingId: string | null;
  confirmedTotal: number | null;
  documents: Array<{ type: 'LABEL' | 'PACKSLIP' | 'RECEIPT' | 'CUSTOM_FORM'; format: 'PDF' | 'PNG' | 'ZPL'; content: Buffer }>;
}

/** Throws if Amazon's answer lacks a shipment id — we never invent one. */
export function parsePurchaseResponse(body: unknown): ParsedPurchase {
  const p = ((body as { payload?: unknown })?.payload ?? body ?? {}) as {
    shipmentId?: string;
    totalChargeWithAdjustments?: Money;
    totalCharge?: Money;
    packageDocumentDetails?: Array<{
      trackingId?: string;
      packageDocuments?: Array<{ type?: string; format?: string; contents?: string }>;
    }>;
  };
  if (!p.shipmentId) throw new Error('Amazon purchaseShipment response had no shipmentId.');
  const detail = p.packageDocumentDetails?.[0];
  const documents: ParsedPurchase['documents'] = [];
  for (const d of detail?.packageDocuments ?? []) {
    if (!d.contents || !d.format || !d.type) continue;
    documents.push({
      type: d.type as ParsedPurchase['documents'][number]['type'],
      format: d.format as 'PDF' | 'PNG' | 'ZPL',
      content: Buffer.from(d.contents, 'base64'),
    });
  }
  return {
    shipmentId: p.shipmentId,
    trackingId: detail?.trackingId ?? null,
    confirmedTotal: amount(p.totalChargeWithAdjustments) ?? amount(p.totalCharge),
    documents,
  };
}

/** Does a decoded label look like the format Amazon claimed? Catches a truncated or wrong payload. */
export function looksLikeFormat(format: 'PDF' | 'PNG' | 'ZPL', buf: Buffer): boolean {
  if (buf.length < 16) return false;
  if (format === 'PDF') return buf.subarray(0, 5).toString('latin1') === '%PDF-';
  if (format === 'PNG') return buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return buf.toString('latin1', 0, Math.min(buf.length, 200)).includes('^XA');
}

export function parseTrackingResponse(body: unknown, trackingId: string): TrackingSnapshot {
  const p = ((body as { payload?: unknown })?.payload ?? body ?? {}) as {
    promisedDeliveryDate?: string;
    summary?: { status?: string };
    eventHistory?: Array<{
      eventCode?: string;
      eventTime?: string;
      shipmentType?: string;
      location?: { city?: string; stateOrRegion?: string; postalCode?: string; countryCode?: string };
    }>;
  };
  const events = (p.eventHistory ?? [])
    .filter((e) => e.eventCode && e.eventTime && Number.isFinite(Date.parse(e.eventTime)))
    .map((e) => ({
      providerCode: `${e.eventCode}${e.shipmentType === 'RETURNS' ? ':RETURNS' : ''}`,
      description: e.eventCode ?? null,
      occurredAt: new Date(e.eventTime!),
      location: [e.location?.city, e.location?.stateOrRegion, e.location?.postalCode].filter(Boolean).join(', ') || null,
      raw: e,
    }));
  return { trackingId, events, summaryStatus: p.summary?.status ?? null, promisedDeliveryDate: p.promisedDeliveryDate ?? null, raw: body };
}

/** Stable per-event key so re-polling the same history never creates duplicates. */
export function trackingDedupeKey(shipmentId: string, e: { providerCode: string; occurredAt: Date; location: string | null }): string {
  return createHash('sha256')
    .update(`${shipmentId}|${e.providerCode}|${e.occurredAt.toISOString()}|${e.location ?? ''}`)
    .digest('hex');
}

/** Maps a snapshot event to a normalized status (null = unmapped, stored but not applied). */
export function normalizeAmazonEvent(providerCode: string) {
  const [code, kind] = providerCode.split(':');
  return mapAmazonEvent(code ?? '', kind === 'RETURNS' ? 'RETURNS' : 'FORWARD');
}
