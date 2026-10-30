import { Injectable } from '@nestjs/common';
import { ShiprocketClient } from '../shiprocket.client';
import { ShiprocketException } from '../shiprocket-errors';
import { parseShiprocketEtd } from '../delivery-eta';
import { CourierSettingsService } from './courier-settings.service';
import { computeChargeable, type WeightPolicy } from './package-engine';
import {
  ProviderRejectedError,
  type ProviderCapabilities,
  type ProviderRate,
  type ProviderStatus,
  type RateFetchResult,
  type ShipmentInput,
  type ShippingProvider,
  type TrackingSnapshot,
} from './provider.types';

/**
 * Shiprocket's documented rate card: 5000 divisor, 0.5 kg slabs. This is what the
 * existing chargeable-weight.ts has always assumed, but individual couriers behind
 * Shiprocket differ — so it stays "unverified" and each quote carries the
 * courier's own `charge_weight` for display.
 */
export const SHIPROCKET_DEFAULT_WEIGHT_POLICY: WeightPolicy = {
  volumetricDivisor: 5000,
  slabKg: 0.5,
  rounding: 'CEIL_TO_SLAB',
  verified: false,
  source: 'Shiprocket standard (individual couriers may differ) — the courier-reported weight is shown beside it',
};

const CAPABILITIES: ProviderCapabilities = {
  rates: true,
  // Booking runs through the existing, battle-tested ShippingService
  // (create order → assign AWB); CourierBookingService delegates to it.
  booking: true,
  labelOnBooking: false,
  labelFormats: ['PDF'],
  tracking: true,
  trackingPush: true,
  // The existing integration has no cancel call; see docs for the manual path.
  cancel: false,
  pickupScheduling: true,
  cod: true,
  prepaid: true,
  maxPackagesPerShipment: 1,
  quoteTtlMinutes: null,
  rebookAfterCancel: false,
};

interface SrCourier {
  courier_company_id?: number | string;
  courier_name?: string;
  rate?: number | string;
  freight_charge?: number | string;
  cod_charges?: number | string;
  other_charges?: number | string;
  rto_charges?: number | string;
  etd?: string;
  estimated_delivery_days?: number | string;
  cod?: number | boolean;
  charge_weight?: number | string;
  pickup_availability?: number | string;
  blocked?: number | boolean;
  suppress_date?: string;
  is_surface?: boolean;
}

const money = (v: unknown): number | null => {
  if (v === undefined || v === null || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
};

@Injectable()
export class ShiprocketProvider implements ShippingProvider {
  readonly key = 'shiprocket' as const;
  readonly displayName = 'Shiprocket';
  readonly capabilities = CAPABILITIES;

  constructor(
    private readonly client: ShiprocketClient,
    private readonly settings: CourierSettingsService,
  ) {}

  async describe(): Promise<ProviderStatus> {
    const row = await this.settings.get(this.key);
    const configured = this.client.configured;
    const disabled = (row.settings as { disabled?: boolean } | null)?.disabled === true;
    const blockers: string[] = [];
    if (!configured) blockers.push('Missing environment variables: SHIPROCKET_EMAIL, SHIPROCKET_PASSWORD.');
    if (row.lastError) blockers.push(`Last error: ${row.lastError}`);
    return {
      provider: this.key,
      displayName: this.displayName,
      configured,
      // Shiprocket was live before this panel existed, so it is on unless an admin turns it off.
      enabled: configured && !disabled,
      environment: 'production',
      verified: Boolean(row.lastVerifiedAt),
      // Already live in production before this panel existed, so it is not gated.
      requiresVerification: false,
      blockers,
      capabilities: CAPABILITIES,
      weightPolicy: await this.settings.weightPolicy(this.key, SHIPROCKET_DEFAULT_WEIGHT_POLICY),
    };
  }

  async getRates(input: ShipmentInput): Promise<RateFetchResult> {
    if (input.packages.length !== 1) {
      throw new ProviderRejectedError('Shiprocket ships one package per shipment.', 'SHIPROCKET_MULTI_PACKAGE');
    }
    const pkg = input.packages[0];
    if (!pkg) throw new ProviderRejectedError('No package to quote.', 'SHIPROCKET_NO_PACKAGE');
    const policy = await this.settings.weightPolicy(this.key, SHIPROCKET_DEFAULT_WEIGHT_POLICY);
    const pickup = input.from.postalCode;
    const params = new URLSearchParams({
      pickup_postcode: pickup,
      delivery_postcode: input.to.postalCode,
      weight: String(pkg.weightGrams / 1000),
      cod: input.isCod ? '1' : '0',
      length: String(pkg.lengthCm),
      breadth: String(pkg.widthCm),
      height: String(pkg.heightCm),
      declared_value: String(pkg.declaredValue ?? input.orderValue),
    });

    let raw: { data?: { available_courier_companies?: SrCourier[] }; message?: string };
    try {
      raw = await this.client.request(`/courier/serviceability/?${params.toString()}`, {
        errorCode: 'SHIPROCKET_SERVICEABILITY_ERROR',
        retries: 1,
      });
    } catch (err) {
      const msg = err instanceof ShiprocketException ? err.message : err instanceof Error ? err.message : 'Shiprocket rates failed.';
      await this.settings.recordFailure(this.key, msg);
      throw new ProviderRejectedError(msg, err instanceof ShiprocketException ? err.code : 'SHIPROCKET_ERROR', true);
    }
    await this.settings.recordSuccess(this.key, 'production', { verify: true });

    const couriers = raw?.data?.available_courier_companies ?? [];
    const rates: ProviderRate[] = couriers
      .filter((c) => c.courier_company_id !== undefined)
      .map((c) => {
        const total = money(c.rate) ?? 0;
        const etd = c.etd ? parseShiprocketEtd(c.etd) : null;
        const days = Number(c.estimated_delivery_days);
        const reportedKg = money(c.charge_weight);
        const blocked = c.blocked === 1 || c.blocked === true;
        const codOk = c.cod === undefined ? null : c.cod === 1 || c.cod === true;
        return {
          provider: 'shiprocket' as const,
          providerName: 'Shiprocket',
          courierId: String(c.courier_company_id),
          courierName: c.courier_name ?? `Courier ${c.courier_company_id}`,
          serviceId: null,
          serviceName: c.is_surface === false ? 'Air' : c.is_surface ? 'Surface' : null,
          currency: 'INR' as const,
          baseCharge: money(c.freight_charge),
          fuelSurcharge: null,
          gst: null,
          codCharge: input.isCod ? money(c.cod_charges) : null,
          otherCharges: money(c.other_charges),
          rtoCharge: money(c.rto_charges),
          // Shiprocket's `rate` is its own all-in figure; GST treatment is not
          // stated, so nothing is added on top.
          totalCharge: total,
          totalIncludesGst: null,
          priceKind: 'QUOTED' as const,
          estimatedDeliveryDate: etd ? new Date(etd).toISOString() : null,
          deliveryDays: Number.isFinite(days) ? days : null,
          pickupDate: null,
          serviceable: !blocked,
          pickupAvailable: c.pickup_availability === undefined ? null : Number(c.pickup_availability) === 1,
          codSupported: codOk,
          prepaidSupported: true,
          expiresAt: null,
          chargeable: computeChargeable(input.packages, policy, reportedKg),
          warnings: blocked ? ['Shiprocket marks this courier as blocked for this lane.'] : [],
          ineligibleReasons: blocked ? ['Courier is blocked for this pickup/delivery pair.'] : [],
          providerRequestRef: null,
          providerRateRef: String(c.courier_company_id),
          rawRate: c,
        };
      });

    return { rates, ineligible: [], raw };
  }

  /** Live tracking snapshot straight from Shiprocket, for the unified timeline. */
  async track(ref: { trackingId: string }): Promise<TrackingSnapshot> {
    const raw = await this.client.request<{ tracking_data?: { shipment_track_activities?: Array<{ date?: string; activity?: string; location?: string; status?: string }>; track_status?: number } }>(
      `/courier/track/awb/${encodeURIComponent(ref.trackingId)}`,
    );
    const acts = raw?.tracking_data?.shipment_track_activities ?? [];
    return {
      trackingId: ref.trackingId,
      summaryStatus: null,
      promisedDeliveryDate: null,
      raw,
      events: acts
        .filter((a) => a.date && Number.isFinite(Date.parse(a.date)))
        .map((a) => ({
          providerCode: a.status ?? a.activity ?? 'UPDATE',
          description: a.activity ?? null,
          occurredAt: new Date(a.date!),
          location: a.location ?? null,
          raw: a,
        })),
    };
  }

  async testConnection() {
    try {
      await this.client.authenticate(true);
      await this.settings.recordSuccess(this.key, 'production', { verify: true });
      return { ok: true, verified: true, message: 'Shiprocket accepted the API credentials.' };
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Shiprocket login failed.';
      await this.settings.recordFailure(this.key, message);
      return { ok: false, verified: false, message };
    }
  }
}
