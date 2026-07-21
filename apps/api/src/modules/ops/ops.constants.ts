/** Document 020 — Enterprise Production, DevOps & Platform Operations */

export const OPS_ENVIRONMENTS = [
  'local',
  'development',
  'testing',
  'staging',
  'production',
  'preview',
] as const;

export type OpsEnvironment = (typeof OPS_ENVIRONMENTS)[number];

export const OPS_SERVICES = ['api', 'web', 'admin', 'worker', 'search', 'infra'] as const;
export type OpsService = (typeof OPS_SERVICES)[number];

export const DEPLOY_STRATEGIES = ['rolling', 'blue-green', 'canary'] as const;
export type DeployStrategy = (typeof DEPLOY_STRATEGIES)[number];

export const DEPLOY_STATUSES = [
  'pending',
  'building',
  'deploying',
  'verifying',
  'success',
  'failed',
  'rolled_back',
] as const;

export const BACKUP_TYPES = ['database', 'media', 'config', 'full'] as const;
export const BACKUP_SCHEDULES = ['daily', 'weekly', 'monthly', 'manual'] as const;

export const INCIDENT_SEVERITIES = ['critical', 'high', 'medium', 'low'] as const;
export const INCIDENT_STATUSES = [
  'open',
  'acknowledged',
  'investigating',
  'mitigated',
  'resolved',
  'post_mortem',
] as const;

export const ALERT_KEYS = [
  'application_down',
  'high_error_rate',
  'database_failure',
  'high_latency',
  'queue_failure',
  'ai_provider_failure',
  'search_failure',
  'low_disk',
  'memory_pressure',
  'certificate_expiry',
  'backup_failed',
  'deploy_failed',
] as const;

export const HEALTH_CHECK_KEYS = [
  'frontend',
  'backend',
  'database',
  'redis',
  'queue',
  'search',
  'ai',
  'storage',
  'email',
  'sms',
] as const;

/** SLO targets */
export const OPS_SLO = {
  availabilityPct: 99.9,
  rollbackMinutes: 5,
  rpoHours: 24,
  rtoHours: 1,
  concurrentUsers: 10_000,
} as const;

export function overallFromChecks(checks: Record<string, string>): 'healthy' | 'degraded' | 'down' {
  const values = Object.values(checks);
  if (!values.length) return 'degraded';
  if (values.some((v) => v === 'error' || v === 'down')) {
    const critical = ['backend', 'database'].filter((k) => checks[k] === 'error' || checks[k] === 'down');
    if (critical.length) return 'down';
    return 'degraded';
  }
  if (values.some((v) => v === 'degraded' || v === 'unknown')) return 'degraded';
  return 'healthy';
}

export function deploymentDurationMs(startedAt?: Date | null, finishedAt?: Date | null): number | undefined {
  if (!startedAt || !finishedAt) return undefined;
  return Math.max(0, finishedAt.getTime() - startedAt.getTime());
}
