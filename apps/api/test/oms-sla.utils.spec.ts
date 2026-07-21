import { describe, expect, it } from 'vitest';
import {
  agingBucket,
  hoursBetween,
  isSlaBreach,
  parseAnalyticsRange,
  stageForStatus,
} from '../src/modules/orders/oms-analytics/oms-sla.utils';

describe('OMS SLA utils', () => {
  it('maps age hours into aging buckets', () => {
    expect(agingBucket(1)).toBe('under_4h');
    expect(agingBucket(10)).toBe('under_24h');
    expect(agingBucket(30)).toBe('under_48h');
    expect(agingBucket(72)).toBe('over_48h');
  });

  it('detects SLA breaches by stage', () => {
    expect(isSlaBreach('confirm', 3)).toBe(false);
    expect(isSlaBreach('confirm', 5)).toBe(true);
    expect(isSlaBreach('pack', 20)).toBe(false);
    expect(isSlaBreach('pack', 25)).toBe(true);
  });

  it('maps statuses to SLA stages', () => {
    expect(stageForStatus('pending')).toBe('confirm');
    expect(stageForStatus('processing')).toBe('pack');
    expect(stageForStatus('shipped')).toBe('ship');
    expect(stageForStatus('delivered')).toBeNull();
  });

  it('computes hours between dates', () => {
    const from = new Date('2026-07-20T10:00:00Z');
    const to = new Date('2026-07-20T14:00:00Z');
    expect(hoursBetween(from, to)).toBe(4);
  });

  it('parses analytics ranges', () => {
    expect(parseAnalyticsRange('7d').days).toBe(7);
    expect(parseAnalyticsRange('90d').days).toBe(90);
    expect(parseAnalyticsRange().days).toBe(30);
  });
});
