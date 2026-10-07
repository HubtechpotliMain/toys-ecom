import { Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull } from 'drizzle-orm';
import { createDatabase, warehouses } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { AppConfigService } from '../../config/config.service';
import { RedisService } from '../../redis/redis.module';
import { ShiprocketClient } from './shiprocket.client';
import { ShiprocketPickupLocationException } from './shiprocket-errors';

/** Short cache — a merchant adding a pickup address should not wait 10 minutes. */
const PICKUP_CACHE_TTL_SECONDS = 300;
const PICKUP_CACHE_KEY = 'shiprocket:pickup-locations';

/**
 * A pickup address as Shiprocket actually returns it, narrowed to the fields we
 * use. Shiprocket's `GET /settings/company/pickup` answers with
 * `{ data: { shipping_address: [...] } }`.
 */
interface ShiprocketPickupAddressRaw {
  id?: number | string;
  pickup_location?: string;
  name?: string;
  email?: string;
  phone?: string | number;
  address?: string;
  address_2?: string;
  city?: string;
  state?: string;
  country?: string;
  pin_code?: string | number;
  status?: number | string;
}

/** Our normalized internal shape. */
export interface PickupLocation {
  id: string;
  /** The nickname. This exact string is what `pickup_location` must carry. */
  name: string;
  address: string;
  city: string;
  state: string;
  pincode: string;
  phone: string;
  email: string;
  active: boolean;
}

export type PickupLocationSource =
  | 'warehouse'
  | 'env'
  | 'sole-active-location'
  | 'none';

export interface ResolvedPickupLocation {
  location: PickupLocation;
  /** Which rule picked it, for logs and the admin health page. */
  source: PickupLocationSource;
}

/** Nicknames differ only by case/whitespace far more often than by substance. */
function normalizeName(value: string | null | undefined): string {
  return (value ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function toPickupLocation(raw: ShiprocketPickupAddressRaw): PickupLocation | null {
  const name = (raw.pickup_location ?? '').trim();
  if (!name) return null;
  return {
    id: String(raw.id ?? name),
    name,
    address: [raw.address, raw.address_2].filter(Boolean).join(', ').trim(),
    city: (raw.city ?? '').trim(),
    state: (raw.state ?? '').trim(),
    pincode: String(raw.pin_code ?? '').trim(),
    phone: String(raw.phone ?? '').trim(),
    email: (raw.email ?? '').trim(),
    // Shiprocket marks a verified/usable address with status 1. Anything else
    // (0 = pending phone/address verification) cannot be shipped from, so it
    // must not be offered as a candidate.
    active: raw.status === undefined || Number(raw.status) === 1,
  };
}

/**
 * Discovers, validates and selects the Shiprocket pickup location.
 *
 * The rule the whole integration rests on: we never send a `pickup_location`
 * string that we have not just seen in the account's own list. A configured
 * value that does not match is a configuration error raised here, with the real
 * candidates attached — not a 422 discovered inside order creation.
 */
@Injectable()
export class ShiprocketPickupLocationService {
  private readonly logger = new Logger(ShiprocketPickupLocationService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly client: ShiprocketClient,
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
  ) {}

  /** Live pickup addresses on the account, normalized. Cached briefly. */
  async listPickupLocations(forceRefresh = false): Promise<PickupLocation[]> {
    if (!forceRefresh) {
      const cached = await this.redis.get(PICKUP_CACHE_KEY).catch(() => null);
      if (cached) {
        try {
          return JSON.parse(cached) as PickupLocation[];
        } catch {
          // Corrupt cache entry — fall through and refetch.
        }
      }
    }

    const data = await this.client.request<{
      data?: { shipping_address?: ShiprocketPickupAddressRaw[] };
      shipping_address?: ShiprocketPickupAddressRaw[];
    }>('/settings/company/pickup', { errorCode: 'SHIPROCKET_PICKUP_LOCATION_ERROR' });

    const rows = data?.data?.shipping_address ?? data?.shipping_address ?? [];
    const locations = rows
      .map(toPickupLocation)
      .filter((l): l is PickupLocation => l !== null);

    await this.redis
      .set(PICKUP_CACHE_KEY, JSON.stringify(locations), PICKUP_CACHE_TTL_SECONDS)
      .catch(() => undefined);

    return locations;
  }

  /** Drops the cached list, e.g. right after an admin fixes the Shiprocket side. */
  async refresh(): Promise<PickupLocation[]> {
    return this.listPickupLocations(true);
  }

  /**
   * Picks the pickup location for an order, in priority order:
   *
   *   1. the allocated warehouse, if its code or name matches a Shiprocket
   *      nickname — the extension point for a second warehouse, costing no
   *      schema change today;
   *   2. SHIPROCKET_PICKUP_LOCATION, if it matches;
   *   3. the account's only active pickup address, if there is exactly one —
   *      the unambiguous single-warehouse case, where demanding configuration
   *      adds nothing;
   *   4. otherwise a configuration error listing the real candidates.
   *
   * Matching is case- and whitespace-insensitive, but the string we send back is
   * always the one Shiprocket gave us, verbatim.
   */
  async resolveForOrder(warehouseId?: string | null): Promise<ResolvedPickupLocation> {
    const all = await this.listPickupLocations();
    const active = all.filter((l) => l.active);
    const configured = this.config.shiprocket.pickupLocation?.trim() || null;

    const byName = new Map(active.map((l) => [normalizeName(l.name), l]));

    if (warehouseId) {
      const warehouse = await this.findWarehouse(warehouseId);
      for (const candidate of [warehouse?.shiprocketPickupLocation, warehouse?.code, warehouse?.name]) {
        const match = candidate ? byName.get(normalizeName(candidate)) : undefined;
        if (match) return { location: match, source: 'warehouse' };
      }
    }

    if (configured) {
      const match = byName.get(normalizeName(configured));
      if (match) return { location: match, source: 'env' };
      // Configured but wrong. This is the failure the admin needs to see, and
      // it is strictly better than letting Shiprocket reject it later: we can
      // name the alternatives.
      throw new ShiprocketPickupLocationException({
        configured,
        available: active.map((l) => l.name),
        source: 'env',
      });
    }

    const sole = active.length === 1 ? active[0] : undefined;
    if (sole) {
      this.logger.log(
        `SHIPROCKET_PICKUP_LOCATION_INFERRED name="${sole.name}" reason=sole_active_location`,
      );
      return { location: sole, source: 'sole-active-location' };
    }

    throw new ShiprocketPickupLocationException({
      configured: null,
      available: active.map((l) => l.name),
      source: 'none',
    });
  }

  /**
   * The pincode shipments are quoted and rated from.
   *
   * Prefers the resolved pickup address's own pincode over the env var, so a
   * rate quote can never be run from a different origin than the parcel is
   * collected from. Falls back to the env value when Shiprocket is unreachable,
   * because serviceability must keep answering on the storefront.
   */
  async resolvePickupPincode(warehouseId?: string | null): Promise<string> {
    try {
      const { location } = await this.resolveForOrder(warehouseId);
      if (location.pincode) return location.pincode;
    } catch (err) {
      this.logger.warn(
        `Falling back to SHIPROCKET_PICKUP_PINCODE for rate quoting: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
    return this.config.shiprocket.pickupPincode;
  }

  private async findWarehouse(warehouseId: string) {
    const [row] = await this.drizzle.db
      .select({
        id: warehouses.id,
        name: warehouses.name,
        code: warehouses.code,
        address: warehouses.address,
      })
      .from(warehouses)
      .where(and(eq(warehouses.id, warehouseId), isNull(warehouses.deletedAt)))
      .limit(1);
    if (!row) return null;
    // An explicit per-warehouse override can be stored on the existing
    // `address` JSON without a migration, which keeps multi-warehouse support
    // open without adding a column nobody uses yet.
    const addr = (row.address ?? {}) as Record<string, unknown>;
    const override = addr.shiprocketPickupLocation;
    return {
      ...row,
      shiprocketPickupLocation: typeof override === 'string' ? override : null,
    };
  }

  /**
   * Read-only integration report for the admin health panel.
   *
   * Reports each fact separately — configured, authenticated, locations found,
   * selection resolvable — because "Shiprocket is broken" is not actionable and
   * these four are. Returns no credentials and no token.
   */
  async health(warehouseId?: string | null) {
    const result = {
      configured: this.client.configured,
      authenticated: false,
      pickupLocations: [] as PickupLocation[],
      activePickupLocationCount: 0,
      configuredPickupLocation: this.config.shiprocket.pickupLocation?.trim() || null,
      resolvedPickupLocation: null as string | null,
      resolvedFrom: 'none' as PickupLocationSource,
      webhookSecretConfigured: Boolean(this.config.shiprocket.webhookSecret),
      errors: [] as Array<{ check: string; code: string; message: string }>,
    };

    if (!result.configured) {
      result.errors.push({
        check: 'credentials',
        code: 'SHIPROCKET_NOT_CONFIGURED',
        message: 'SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD are not set on the API service.',
      });
      return result;
    }

    try {
      await this.client.authenticate();
      result.authenticated = true;
    } catch (err) {
      result.errors.push({
        check: 'authentication',
        code: (err as { code?: string }).code ?? 'SHIPROCKET_AUTH_ERROR',
        message: err instanceof Error ? err.message : String(err),
      });
      return result;
    }

    try {
      result.pickupLocations = await this.listPickupLocations(true);
      result.activePickupLocationCount = result.pickupLocations.filter((l) => l.active).length;
    } catch (err) {
      result.errors.push({
        check: 'pickupLocations',
        code: (err as { code?: string }).code ?? 'SHIPROCKET_PICKUP_LOCATION_ERROR',
        message: err instanceof Error ? err.message : String(err),
      });
      return result;
    }

    try {
      const resolved = await this.resolveForOrder(warehouseId);
      result.resolvedPickupLocation = resolved.location.name;
      result.resolvedFrom = resolved.source;
    } catch (err) {
      result.errors.push({
        check: 'pickupLocationSelection',
        code: (err as { code?: string }).code ?? 'SHIPROCKET_PICKUP_LOCATION_ERROR',
        message: err instanceof Error ? err.message : String(err),
      });
    }

    return result;
  }
}
