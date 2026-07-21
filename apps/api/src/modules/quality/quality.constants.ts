/** Document 019 — Enterprise Quality Engineering & Testing Platform */

export const QUALITY_SUITE_TYPES = [
  'unit',
  'integration',
  'api',
  'e2e',
  'visual',
  'accessibility',
  'performance',
  'load',
  'security',
  'smoke',
  'regression',
  'contract',
] as const;

export type QualitySuiteType = (typeof QUALITY_SUITE_TYPES)[number];

export const QUALITY_RUN_STATUSES = [
  'queued',
  'running',
  'passed',
  'failed',
  'cancelled',
  'skipped',
] as const;

export type QualityRunStatus = (typeof QUALITY_RUN_STATUSES)[number];

export const DEFAULT_COVERAGE_THRESHOLDS = {
  lines: 70,
  branches: 60,
  functions: 65,
  statements: 70,
} as const;

export const QUALITY_GATE_CHECKS = [
  'unit',
  'integration',
  'e2e',
  'coverage',
  'security',
  'accessibility',
  'performance',
  'contracts',
] as const;

export type QualityGateCheck = (typeof QUALITY_GATE_CHECKS)[number];

/** Deployment readiness — all blocking checks must pass */
export const DEPLOYMENT_GATE_NAME = 'deployment-readiness';

export const E2E_JOURNEYS = [
  'customer_registration',
  'login',
  'search',
  'browse_products',
  'wishlist',
  'cart',
  'checkout',
  'payment',
  'order_tracking',
  'returns',
  'admin_login',
  'product_management',
  'inventory',
  'marketing_campaigns',
  'cms_publishing',
] as const;

export const VISUAL_PAGES = [
  'homepage',
  'category',
  'product',
  'cart',
  'checkout',
  'admin_dashboard',
] as const;

export function passRate(passed: number, failed: number, skipped = 0): number {
  const total = passed + failed + skipped;
  if (!total) return 100;
  return Math.round((passed / total) * 10000) / 100;
}

export function gateScore(checks: Record<string, boolean>): number {
  const values = Object.values(checks);
  if (!values.length) return 0;
  const ok = values.filter(Boolean).length;
  return Math.round((ok / values.length) * 10000) / 100;
}
