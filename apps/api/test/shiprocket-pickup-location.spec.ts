import { describe, expect, it, vi } from 'vitest';
import { ShiprocketPickupLocationService } from '../src/modules/shipping/pickup-location.service';
import {
  ShiprocketException,
  ShiprocketPickupLocationException,
  classifyProviderMessage,
} from '../src/modules/shipping/shiprocket-errors';

/**
 * Shiprocket's own response shape for GET /settings/company/pickup:
 * `{ data: { shipping_address: [...] } }`.
 */
const srResponse = (rows: Array<Record<string, unknown>>) => ({
  data: { shipping_address: rows },
});

const address = (pickup_location: string, over: Record<string, unknown> = {}) => ({
  id: 101,
  pickup_location,
  name: 'Warehouse Manager',
  phone: '9999999999',
  address: '12 Station Road',
  city: 'New Delhi',
  state: 'Delhi',
  country: 'India',
  pin_code: '110020',
  email: 'ops@example.com',
  status: 1,
  ...over,
});

/** No Redis, no DB, no network — the resolution rules are what is under test. */
function makeService(opts: {
  rows: Array<Record<string, unknown>>;
  configured?: string;
  warehouse?: { id: string; name: string; code: string; address?: Record<string, unknown> } | null;
}) {
  const request = vi.fn().mockResolvedValue(srResponse(opts.rows));
  const client = { request, configured: true, authenticate: vi.fn() };
  const config = {
    shiprocket: {
      pickupLocation: opts.configured,
      pickupPincode: '110001',
      webhookSecret: 'x',
    },
  };
  // RedisService is bypassed: get() always misses so every call re-reads.
  const redis = {
    get: vi.fn().mockResolvedValue(null),
    set: vi.fn().mockResolvedValue(undefined),
    del: vi.fn().mockResolvedValue(undefined),
  };
  const drizzle = {
    db: {
      select: () => ({
        from: () => ({
          where: () => ({ limit: async () => (opts.warehouse ? [opts.warehouse] : []) }),
        }),
      }),
    },
  };
  const service = new ShiprocketPickupLocationService(
    drizzle as never,
    client as never,
    config as never,
    redis as never,
  );
  return { service, request };
}

describe('ShiprocketPickupLocationService.listPickupLocations', () => {
  it('normalizes Shiprocket pickup addresses to the internal shape', async () => {
    const { service } = makeService({
      rows: [address('Khilona Junction Delhi', { address_2: 'Block B' })],
    });
    const [loc] = await service.listPickupLocations();
    expect(loc).toMatchObject({
      name: 'Khilona Junction Delhi',
      address: '12 Station Road, Block B',
      city: 'New Delhi',
      pincode: '110020',
      active: true,
    });
  });

  it('treats a non-1 status as inactive — an unverified address cannot ship', async () => {
    const { service } = makeService({ rows: [address('Pending Warehouse', { status: 0 })] });
    const [loc] = await service.listPickupLocations();
    expect(loc?.active).toBe(false);
  });
});

describe('ShiprocketPickupLocationService.resolveForOrder', () => {
  it('uses the configured location when it matches the account', async () => {
    const { service } = makeService({
      rows: [address('Khilona Junction Delhi'), address('Mumbai Hub', { id: 102 })],
      configured: 'Khilona Junction Delhi',
    });
    const resolved = await service.resolveForOrder();
    expect(resolved.location.name).toBe('Khilona Junction Delhi');
    expect(resolved.source).toBe('env');
  });

  it('matches past case and whitespace differences but sends the account spelling', async () => {
    const { service } = makeService({
      rows: [address('Khilona Junction Delhi')],
      configured: '  khilona   junction delhi ',
    });
    const resolved = await service.resolveForOrder();
    // What goes on the wire is Shiprocket's own string, never the operator's.
    expect(resolved.location.name).toBe('Khilona Junction Delhi');
  });

  // The production bug: SHIPROCKET_PICKUP_LOCATION unset meant the zod default
  // 'Primary' was shipped to an account that had no such nickname, and every
  // order came back "Wrong Pickup location entered".
  it('raises a configuration error naming the real locations when the configured one is absent', async () => {
    const { service } = makeService({
      rows: [address('Khilona Junction Delhi')],
      configured: 'Primary',
    });
    await expect(service.resolveForOrder()).rejects.toBeInstanceOf(
      ShiprocketPickupLocationException,
    );
    const err = await service.resolveForOrder().catch((e) => e as ShiprocketPickupLocationException);
    expect(err.details.availablePickupLocations).toEqual(['Khilona Junction Delhi']);
    expect(err.details.configuredPickupLocation).toBe('Primary');
    expect(err.retryable).toBe(false);
  });

  it('falls back to the sole active location when nothing is configured', async () => {
    const { service } = makeService({ rows: [address('Khilona Junction Delhi')] });
    const resolved = await service.resolveForOrder();
    expect(resolved.location.name).toBe('Khilona Junction Delhi');
    expect(resolved.source).toBe('sole-active-location');
  });

  it('refuses to guess when nothing is configured and several locations exist', async () => {
    const { service } = makeService({
      rows: [address('Delhi Hub'), address('Mumbai Hub', { id: 102 })],
    });
    await expect(service.resolveForOrder()).rejects.toBeInstanceOf(
      ShiprocketPickupLocationException,
    );
  });

  it('ignores inactive locations when inferring', async () => {
    const { service } = makeService({
      rows: [address('Delhi Hub'), address('Unverified Hub', { id: 102, status: 0 })],
    });
    const resolved = await service.resolveForOrder();
    expect(resolved.location.name).toBe('Delhi Hub');
    expect(resolved.source).toBe('sole-active-location');
  });

  it('prefers the allocated warehouse over the env value — the multi-warehouse path', async () => {
    const { service } = makeService({
      rows: [address('Delhi Hub'), address('Mumbai Hub', { id: 102 })],
      configured: 'Delhi Hub',
      warehouse: { id: 'w1', name: 'Mumbai Hub', code: 'MUM', address: {} },
    });
    const resolved = await service.resolveForOrder('w1');
    expect(resolved.location.name).toBe('Mumbai Hub');
    expect(resolved.source).toBe('warehouse');
  });

  it('honours an explicit per-warehouse override stored on the warehouse address', async () => {
    const { service } = makeService({
      rows: [address('Delhi Hub'), address('Mumbai Hub', { id: 102 })],
      warehouse: {
        id: 'w1',
        name: 'Western DC',
        code: 'WDC',
        address: { shiprocketPickupLocation: 'Mumbai Hub' },
      },
    });
    const resolved = await service.resolveForOrder('w1');
    expect(resolved.location.name).toBe('Mumbai Hub');
    expect(resolved.source).toBe('warehouse');
  });
});

describe('ShiprocketPickupLocationService.resolvePickupPincode', () => {
  it('quotes rates from the pickup address, not the env default', async () => {
    const { service } = makeService({ rows: [address('Delhi Hub', { pin_code: '110020' })] });
    expect(await service.resolvePickupPincode()).toBe('110020');
  });

  it('falls back to the env pincode so storefront serviceability keeps answering', async () => {
    const { service } = makeService({ rows: [], configured: 'Delhi Hub' });
    expect(await service.resolvePickupPincode()).toBe('110001');
  });
});

describe('error taxonomy', () => {
  it('classifies the production provider message as a pickup-location error', () => {
    expect(
      classifyProviderMessage(
        'Wrong Pickup location entered. Please choose one location from the data given',
        'SHIPROCKET_ORDER_CREATE_ERROR',
      ),
    ).toBe('SHIPROCKET_PICKUP_LOCATION_ERROR');
  });

  // Retrying a wrong pickup location just burns quota and delays the real fix.
  it('marks configuration errors non-retryable and transport errors retryable', () => {
    expect(new ShiprocketException('SHIPROCKET_VALIDATION_ERROR', { message: 'x' }).retryable).toBe(
      false,
    );
    expect(
      new ShiprocketException('SHIPROCKET_PICKUP_LOCATION_ERROR', { message: 'x' }).retryable,
    ).toBe(false);
    expect(new ShiprocketException('SHIPROCKET_TIMEOUT', { message: 'x' }).retryable).toBe(true);
    expect(new ShiprocketException('SHIPROCKET_RATE_LIMIT', { message: 'x' }).retryable).toBe(true);
    expect(new ShiprocketException('SHIPROCKET_UPSTREAM_ERROR', { message: 'x' }).retryable).toBe(
      true,
    );
  });

  it('exposes structured details under meta, which the exception filter forwards', () => {
    const err = new ShiprocketPickupLocationException({
      configured: 'Primary',
      available: ['Delhi Hub'],
      source: 'env',
    });
    const body = err.getResponse() as { code: string; meta: Record<string, unknown> };
    expect(body.code).toBe('SHIPROCKET_PICKUP_LOCATION_ERROR');
    expect(body.meta.availablePickupLocations).toEqual(['Delhi Hub']);
    // Nothing credential-shaped may ride along in an error body.
    expect(JSON.stringify(body)).not.toMatch(/password|token|bearer/i);
  });
});
