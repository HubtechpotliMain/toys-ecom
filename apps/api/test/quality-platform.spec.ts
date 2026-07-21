import { describe, expect, it } from 'vitest';
import { buildUser, buildProduct, buildOrder, buildCart, buildCoupon, fixtures } from './quality/factories';
import {
  DEFAULT_COVERAGE_THRESHOLDS,
  QUALITY_GATE_CHECKS,
  QUALITY_SUITE_TYPES,
  E2E_JOURNEYS,
  passRate,
  gateScore,
} from '../src/modules/quality/quality.constants';
import { ContractEngineService } from '../src/modules/quality/engines/contract-engine.service';
import { QualityGateEngineService } from '../src/modules/quality/engines/quality-gate-engine.service';

describe('Quality Platform constants', () => {
  it('registers all suite types', () => {
    expect(QUALITY_SUITE_TYPES).toContain('e2e');
    expect(QUALITY_SUITE_TYPES).toContain('contract');
    expect(QUALITY_SUITE_TYPES).toContain('security');
  });

  it('defines coverage thresholds', () => {
    expect(DEFAULT_COVERAGE_THRESHOLDS.lines).toBeGreaterThanOrEqual(70);
  });

  it('lists deployment gate checks', () => {
    expect(QUALITY_GATE_CHECKS).toContain('coverage');
    expect(QUALITY_GATE_CHECKS).toContain('security');
  });

  it('lists critical e2e journeys', () => {
    expect(E2E_JOURNEYS).toContain('checkout');
    expect(E2E_JOURNEYS).toContain('payment');
  });

  it('computes pass rate and gate score', () => {
    expect(passRate(9, 1)).toBe(90);
    expect(gateScore({ a: true, b: true, c: false })).toBeCloseTo(66.67, 1);
  });
});

describe('Test data factories', () => {
  it('builds reusable entities', () => {
    const user = buildUser({ email: 'a@b.com' });
    const product = buildProduct({ price: 100 });
    const order = buildOrder({ userId: user.id });
    const cart = buildCart({ userId: user.id });
    const coupon = buildCoupon({ code: 'WELCOME10' });
    expect(user.email).toBe('a@b.com');
    expect(product.price).toBe(100);
    expect(order.userId).toBe(user.id);
    expect(cart.items.length).toBeGreaterThan(0);
    expect(coupon.code).toBe('WELCOME10');
    expect(fixtures.pincode).toBe('110001');
  });
});

describe('QualityGateEngineService', () => {
  it('passes when all checks true', async () => {
    const inserted: unknown[] = [];
    const engine = new QualityGateEngineService({
      insertGate: async (data: unknown) => {
        inserted.push(data);
        return [{ id: 'gate-1', ...(data as object) }];
      },
      latestGates: async () => [],
    } as never);

    const checks = Object.fromEntries(QUALITY_GATE_CHECKS.map((k) => [k, true]));
    const result = await engine.evaluate({ checks: checks as never });
    expect(result.status).toBe('passed');
    expect(result.allowDeploy).toBe(true);
    expect(result.score).toBe(100);
  });

  it('blocks deploy when checks fail', async () => {
    const engine = new QualityGateEngineService({
      insertGate: async (data: unknown) => [{ id: 'gate-2', ...(data as object) }],
      latestGates: async () => [],
    } as never);

    const result = await engine.evaluate({
      checks: { unit: true, coverage: false } as never,
      blocking: true,
    });
    expect(result.status).toBe('failed');
    expect(result.allowDeploy).toBe(false);
  });
});

describe('ContractEngineService', () => {
  it('validates required fields', async () => {
    const contracts = [
      {
        slug: 'web-api-auth',
        schema: { requiredFields: ['tokens', 'user'] },
      },
    ];
    const engine = new ContractEngineService({
      listContracts: async () => contracts,
      updateContractStatus: async () => [],
    } as never);

    const ok = await engine.validate('web-api-auth', {
      tokens: { accessToken: 'x' },
      user: { id: '1' },
    });
    expect(ok.ok).toBe(true);

    const bad = await engine.validate('web-api-auth', { tokens: {} });
    expect(bad.ok).toBe(false);
    expect(bad.errors).toContain('missing_field:user');
  });
});
