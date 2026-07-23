import { describe, expect, it } from 'vitest';
import {
  CONSENT_TYPES,
  DEFAULT_FILE_POLICY,
  FRAUD_SIGNAL_TYPES,
  PERMISSION_CATALOG,
  RISK_THRESHOLDS,
  SECURITY_EVENT_TYPES,
} from '../src/modules/security/security.constants';
import { FraudEngineService } from '../src/modules/security/engines/fraud-engine.service';

describe('Security Platform constants', () => {
  it('exposes core event and fraud taxonomies', () => {
    expect(SECURITY_EVENT_TYPES).toContain('login_failure');
    expect(SECURITY_EVENT_TYPES).toContain('fraud_signal');
    expect(FRAUD_SIGNAL_TYPES).toContain('coupon_abuse');
    expect(CONSENT_TYPES).toContain('cookie_analytics');
  });

  it('centralizes permission catalog including security:manage', () => {
    const names = PERMISSION_CATALOG.map((p) => p.name);
    expect(names).toContain('security:manage');
    expect(names).toContain('cms:publish');
    expect(names).toContain('analytics:export');
  });

  it('defines file upload defaults', () => {
    expect(DEFAULT_FILE_POLICY.maxBytes).toBeGreaterThan(0);
    expect(DEFAULT_FILE_POLICY.allowedMime).toContain('image/webp');
    expect(DEFAULT_FILE_POLICY.virusScanHook).toBe(false);
  });
});

describe('FraudEngineService scoring', () => {
  const fakeRepo = {
    getIpReputation: async () => [],
    insertFraudSignal: async (data: unknown) => [{ id: 'sig-1', ...(data as object) }],
    upsertIpReputation: async () => [],
    listFraudSignals: async () => [],
    resolveFraudSignal: async () => [],
  };
  const fakePolicies = {
    getPolicyConfig: async (_slug: string, fallback: Record<string, unknown>) => fallback,
  };
  const fakeAudit = {
    record: async () => null,
  };

  const engine = new FraudEngineService(
    fakeRepo as never,
    fakePolicies as never,
    fakeAudit as never,
  );

  it('scores elevated login attempts', async () => {
    const result = await engine.evaluate({
      signalType: 'velocity_login',
      context: { attempts: 5 },
    });
    expect(result.riskScore).toBeGreaterThanOrEqual(RISK_THRESHOLDS.low);
    expect(result.reasons.length).toBeGreaterThan(0);
    expect(result.signalId).toBe('sig-1');
  });

  it('blocks at extreme multi-account + IP risk', async () => {
    const result = await engine.evaluate({
      signalType: 'multiple_accounts',
      context: { accountsOnIp: 10 },
    });
    expect(result.riskScore).toBeGreaterThanOrEqual(50);
    expect(result.level).not.toBe('none');
  });

  it('allows clean low-risk context', async () => {
    const result = await engine.evaluate({
      signalType: 'velocity_checkout',
      context: { ordersPerHour: 1, ordersPerDay: 2 },
    });
    expect(result.allow).toBe(true);
    expect(result.riskScore).toBeLessThan(RISK_THRESHOLDS.low);
  });
});
