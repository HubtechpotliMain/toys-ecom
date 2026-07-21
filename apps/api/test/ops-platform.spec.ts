import { describe, expect, it } from 'vitest';
import {
  ALERT_KEYS,
  BACKUP_TYPES,
  DEPLOY_STRATEGIES,
  HEALTH_CHECK_KEYS,
  OPS_ENVIRONMENTS,
  OPS_SLO,
  deploymentDurationMs,
  overallFromChecks,
} from '../src/modules/ops/ops.constants';
import { BackupEngineService } from '../src/modules/ops/engines/backup-engine.service';

describe('Ops Platform constants', () => {
  it('lists multi-environment slugs', () => {
    expect(OPS_ENVIRONMENTS).toContain('staging');
    expect(OPS_ENVIRONMENTS).toContain('production');
    expect(OPS_ENVIRONMENTS).toContain('preview');
  });

  it('supports zero-downtime strategies', () => {
    expect(DEPLOY_STRATEGIES).toEqual(expect.arrayContaining(['rolling', 'blue-green', 'canary']));
  });

  it('defines enterprise SLO targets', () => {
    expect(OPS_SLO.availabilityPct).toBe(99.9);
    expect(OPS_SLO.rollbackMinutes).toBeLessThanOrEqual(5);
    expect(OPS_SLO.concurrentUsers).toBe(10_000);
  });

  it('covers critical health keys', () => {
    for (const k of ['backend', 'database', 'redis', 'search', 'ai']) {
      expect(HEALTH_CHECK_KEYS).toContain(k);
    }
  });

  it('aggregates overall health', () => {
    expect(overallFromChecks({ backend: 'ok', database: 'ok' })).toBe('healthy');
    expect(overallFromChecks({ backend: 'ok', database: 'error' })).toBe('down');
    expect(overallFromChecks({ backend: 'ok', database: 'ok', search: 'degraded' })).toBe(
      'degraded',
    );
  });

  it('computes deployment duration', () => {
    const a = new Date('2026-01-01T00:00:00Z');
    const b = new Date('2026-01-01T00:00:30Z');
    expect(deploymentDurationMs(a, b)).toBe(30_000);
  });

  it('lists backup types and alert catalog', () => {
    expect(BACKUP_TYPES).toContain('database');
    expect(ALERT_KEYS).toContain('application_down');
    expect(ALERT_KEYS).toContain('backup_failed');
  });
});

describe('BackupEngineService', () => {
  it('checksums payloads', () => {
    const engine = new BackupEngineService({} as never);
    const a = engine.checksumPayload('hello');
    const b = engine.checksumPayload('hello');
    expect(a).toBe(b);
    expect(a).toHaveLength(64);
  });

  it('exposes schedule policy with RPO/RTO', () => {
    const engine = new BackupEngineService({} as never);
    const policy = engine.schedulePolicy();
    expect(policy.rpoHours).toBe(24);
    expect(policy.rtoHours).toBe(1);
    expect(policy.database.daily).toBe(true);
  });
});
