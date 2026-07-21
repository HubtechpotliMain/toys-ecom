/** SLA thresholds (hours) for ops aging buckets. */
export const SLA_THRESHOLDS_HOURS = {
  confirm: 4,
  pack: 24,
  ship: 48,
  deliver: 120,
  returnQc: 48,
} as const;

export type AgingBucket = 'under_4h' | 'under_24h' | 'under_48h' | 'over_48h';

export function agingBucket(ageHours: number): AgingBucket {
  if (ageHours < 4) return 'under_4h';
  if (ageHours < 24) return 'under_24h';
  if (ageHours < 48) return 'under_48h';
  return 'over_48h';
}

export function hoursBetween(from: Date, to: Date): number {
  return Math.max(0, (to.getTime() - from.getTime()) / 3_600_000);
}

export function isSlaBreach(
  stage: keyof typeof SLA_THRESHOLDS_HOURS,
  ageHours: number,
): boolean {
  return ageHours > SLA_THRESHOLDS_HOURS[stage];
}

/** Open ops statuses that should appear on the SLA aging board. */
export const SLA_OPEN_STATUSES = [
  'pending',
  'confirmed',
  'processing',
  'packed',
  'ready_to_ship',
  'shipped',
  'out_for_delivery',
] as const;

export function stageForStatus(status: string): keyof typeof SLA_THRESHOLDS_HOURS | null {
  switch (status) {
    case 'pending':
      return 'confirm';
    case 'confirmed':
    case 'processing':
    case 'packed':
    case 'ready_to_ship':
      return 'pack';
    case 'shipped':
    case 'out_for_delivery':
      return 'ship';
    default:
      return null;
  }
}

export function parseAnalyticsRange(range?: string): { from: Date; days: number } {
  const days = range === '7d' ? 7 : range === '90d' ? 90 : 30;
  const from = new Date();
  from.setHours(0, 0, 0, 0);
  from.setDate(from.getDate() - days);
  return { from, days };
}
