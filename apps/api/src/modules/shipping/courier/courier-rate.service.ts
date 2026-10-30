import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OrdersRepository } from '../../orders/orders.repository';
import { SettingsService } from '../../settings/settings.service';
import { ShiprocketPickupLocationService } from '../pickup-location.service';
import { normalizeIndianMobile } from '../package-estimator';
import { CourierRepository } from './courier.repository';
import { CourierProviderRegistry } from './courier-provider.registry';
import type { NormalizedPackage } from './package-engine';
import { hashPackages } from './package-hash';
import { applyEligibility, computeSavings, resolveCodAmount, sortRates, type RateSort } from './rate-comparison';
import type { ProviderAddress, ProviderKey, ProviderRate, ShipmentInput, ShippingRate } from './provider.types';

/** Orders in these states can be quoted and booked; the same gate as shipment creation. */
export const SHIPPABLE_ORDER_STATUSES = ['packed', 'ready_to_ship', 'processing', 'confirmed'];

/** A provider that has not answered by now is reported as failed; the others are not held up. */
const PROVIDER_DEADLINE_MS = 30_000;

export interface ProviderOutcome {
  provider: ProviderKey;
  name: string;
  status: 'ok' | 'error' | 'skipped';
  message: string | null;
  code: string | null;
  durationMs: number;
  rateCount: number;
  ineligible: Array<{ courierName: string; serviceName: string; reasons: string[] }>;
}

function withDeadline<T>(p: Promise<T>, ms: number): Promise<T> {
  let timer: NodeJS.Timeout;
  return Promise.race([
    p,
    new Promise<never>((_, rej) => {
      timer = setTimeout(() => rej(Object.assign(new Error(`No answer within ${ms / 1000}s.`), { code: 'PROVIDER_DEADLINE' })), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

@Injectable()
export class CourierRateService {
  private readonly logger = new Logger(CourierRateService.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly settings: SettingsService,
    private readonly repo: CourierRepository,
    private readonly registry: CourierProviderRegistry,
    private readonly pickupLocations: ShiprocketPickupLocationService,
  ) {}

  /**
   * Everything a courier needs, built once from the order, the saved package and
   * the warehouse. The package must have been saved by an admin: it is never
   * guessed from the catalogue at quote time.
   */
  async buildShipmentInput(orderId: string): Promise<{ input: ShipmentInput; packageHash: string; order: NonNullable<Awaited<ReturnType<OrdersRepository['findById']>>[0]> }> {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    if (!SHIPPABLE_ORDER_STATUSES.includes(order.status)) {
      throw new BadRequestException(`Rates are available once an order is packed or confirmed (this one is "${order.status}").`);
    }

    const saved = await this.repo.getPackages(orderId);
    if (!saved) {
      throw new BadRequestException({
        statusCode: 400,
        code: 'PACKAGE_REQUIRED',
        message: 'Enter and save the final packed weight and dimensions before fetching rates.',
      });
    }
    const packages = saved.packages as NormalizedPackage[];

    const a = (order.shippingAddress ?? {}) as Record<string, string>;
    const phone = normalizeIndianMobile(a.phone);
    const to: ProviderAddress = {
      name: a.fullName ?? 'Customer',
      line1: a.line1 ?? '',
      line2: a.line2 ?? undefined,
      city: a.city ?? '',
      state: a.state ?? '',
      postalCode: (a.postalCode ?? '').trim(),
      countryCode: (a.country ?? 'IN').slice(0, 2).toUpperCase(),
      phone: phone ?? undefined,
      email: a.email || undefined,
    };

    const warehouse = await this.repo.getWarehouse(order.warehouseId ?? null);
    const wAddr = (warehouse?.address ?? {}) as Record<string, string>;
    const fromPin = (warehouse?.pincode ?? '').trim() || (await this.pickupLocations.resolvePickupPincode(order.warehouseId));
    const publicSettings = (await this.settings.getPublicSettings()) as Record<string, string>;
    const from: ProviderAddress = {
      name: warehouse?.manager || warehouse?.name || publicSettings.company_name || 'Khilona Junction',
      companyName: publicSettings.company_name || 'Khilona Junction',
      line1: wAddr.line1 || wAddr.addressLine1 || wAddr.street || wAddr.address || '',
      line2: wAddr.line2 || wAddr.addressLine2 || undefined,
      city: warehouse?.city || wAddr.city || '',
      state: warehouse?.state || wAddr.state || '',
      postalCode: fromPin,
      countryCode: 'IN',
      phone: normalizeIndianMobile(warehouse?.phone) ?? undefined,
      email: warehouse?.email || undefined,
    };

    const items = await this.orders.getItems(orderId);
    const { isCod, codAmount } = resolveCodAmount(order);

    const input: ShipmentInput = {
      orderId,
      orderNumber: order.orderNumber,
      isCod,
      codAmount,
      orderValue: Number(order.totalAmount),
      currency: 'INR',
      from,
      to,
      packages,
      items: items.map((i) => ({
        name: i.productName,
        sku: i.variantSku,
        quantity: i.quantity,
        unitPrice: Number(i.unitPrice),
      })),
      sellerGstin: publicSettings.gstin ?? null,
    };
    return { input, packageHash: saved.packageHash, order };
  }

  /**
   * A throw-away shipment for "Test connection": the real warehouse as origin, a
   * small parcel, and a destination chosen by the admin. It is only ever sent to
   * a rates endpoint (non-binding, books nothing) and is never persisted.
   */
  async buildProbeInput(probe: { pincode: string; city: string; state: string }): Promise<ShipmentInput> {
    const warehouse = await this.repo.getWarehouse(null);
    if (!warehouse) throw new BadRequestException('Add a warehouse first — a connection test needs a pickup address.');
    const wAddr = (warehouse.address ?? {}) as Record<string, string>;
    const publicSettings = (await this.settings.getPublicSettings()) as Record<string, string>;
    const phone = normalizeIndianMobile(warehouse.phone) ?? undefined;
    return {
      orderId: 'probe',
      orderNumber: 'CONNECTION-TEST',
      isCod: false,
      codAmount: 0,
      orderValue: 500,
      currency: 'INR',
      from: {
        name: warehouse.manager || warehouse.name,
        companyName: publicSettings.company_name || 'Khilona Junction',
        line1: wAddr.line1 || wAddr.addressLine1 || wAddr.street || wAddr.address || '',
        line2: wAddr.line2 || undefined,
        city: warehouse.city || wAddr.city || '',
        state: warehouse.state || wAddr.state || '',
        postalCode: (warehouse.pincode ?? '').trim(),
        countryCode: 'IN',
        phone,
        email: warehouse.email || undefined,
      },
      to: { name: 'Connection Test', line1: 'Connection test address', city: probe.city, state: probe.state, postalCode: probe.pincode, countryCode: 'IN', phone },
      packages: [
        {
          weightGrams: 500, lengthCm: 20, widthCm: 15, heightCm: 10,
          packageType: 'BOX', material: null, declaredValue: 500, contents: 'Connection test', fragile: false, instructions: null,
          entered: { weight: 500, weightUnit: 'g', length: 20, width: 15, height: 10, dimensionUnit: 'cm' },
        },
      ],
      items: [{ name: 'Connection test', quantity: 1, unitPrice: 500 }],
      sellerGstin: publicSettings.gstin ?? null,
    };
  }

  /**
   * Quotes every usable provider independently. One provider failing, timing
   * out or returning garbage never affects another; each outcome is reported.
   * Nothing is booked here, and no quote is ever chosen automatically.
   */
  async compare(orderId: string, sort: RateSort = 'cheapest', adminId?: string) {
    const { input, packageHash } = await this.buildShipmentInput(orderId);
    const statuses = await this.registry.statuses();
    const usable = new Set((await this.registry.usable()).map((p) => p.key));

    const outcomes: ProviderOutcome[] = [];
    const collected: Array<{ provider: ProviderKey; rates: ProviderRate[] }> = [];

    await Promise.all(
      this.registry.all().map(async (provider) => {
        const status = statuses.find((s) => s.provider === provider.key)!;
        const base = { provider: provider.key, name: provider.displayName, durationMs: 0, rateCount: 0, ineligible: [] as ProviderOutcome['ineligible'] };
        if (!usable.has(provider.key)) {
          outcomes.push({
            ...base,
            status: 'skipped',
            code: !status.configured ? 'NOT_CONFIGURED' : !status.enabled ? 'DISABLED' : 'NOT_VERIFIED',
            message: !status.configured
              ? status.blockers[0] ?? 'Not configured.'
              : !status.enabled
                ? 'Switched off in Shipping → Providers.'
                : 'Not verified yet — run "Test connection".',
          });
          return;
        }
        const started = Date.now();
        try {
          const res = await withDeadline(provider.getRates(input), PROVIDER_DEADLINE_MS);
          collected.push({ provider: provider.key, rates: res.rates });
          outcomes.push({ ...base, status: 'ok', code: null, message: null, durationMs: Date.now() - started, rateCount: res.rates.length, ineligible: res.ineligible });
        } catch (err) {
          const message = err instanceof Error ? err.message : 'Rate lookup failed.';
          const code = (err as { code?: string }).code ?? 'PROVIDER_ERROR';
          this.logger.warn(`COURIER_RATES_FAILED order=${orderId} provider=${provider.key} code=${code} reason=${message}`);
          outcomes.push({ ...base, status: 'error', code, message, durationMs: Date.now() - started });
        }
      }),
    );

    // Persist so booking is bound to a stored price, never to one the browser sends back.
    const persisted: ShippingRate[] = [];
    for (const { provider, rates } of collected) {
      for (const r of rates) {
        const { providerRequestRef, providerRateRef, rawRate, ...rate } = r;
        const row = (await this.repo.insertQuote({
          orderId,
          provider,
          courierId: r.courierId,
          courierName: r.courierName,
          serviceId: r.serviceId,
          serviceName: r.serviceName,
          providerRequestRef,
          providerRateRef,
          totalCharge: r.totalCharge.toFixed(2),
          codAmount: input.codAmount.toFixed(2),
          packageHash,
          destinationPincode: input.to.postalCode,
          destinationState: input.to.state,
          rate: rate as never,
          rawRate: (rawRate ?? null) as never,
          expiresAt: r.expiresAt ? new Date(r.expiresAt) : null,
          createdBy: adminId ?? null,
        }))[0];
        if (!row) throw new Error('Quote could not be stored.');
        persisted.push({ ...rate, quoteId: row.id });
      }
    }

    const now = new Date();
    const rates = sortRates(applyEligibility(persisted, input, now), sort);
    const savings = computeSavings(rates);
    const anyOk = outcomes.some((o) => o.status === 'ok');

    return {
      orderId,
      fetchedAt: now.toISOString(),
      packageHash,
      packages: input.packages,
      isCod: input.isCod,
      codAmount: input.codAmount,
      sort,
      providers: outcomes.sort((a, b) => a.name.localeCompare(b.name)),
      rates,
      savings,
      allFailed: !anyOk && outcomes.some((o) => o.status === 'error'),
      noProviders: outcomes.every((o) => o.status === 'skipped'),
    };
  }
}
