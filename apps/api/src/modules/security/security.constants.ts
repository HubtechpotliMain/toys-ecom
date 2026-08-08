/** Document 018 — Enterprise Security & Compliance Platform */

export const SECURITY_EVENT_TYPES = [
  'login_success',
  'login_failure',
  'logout',
  'password_reset',
  'permission_denied',
  'role_change',
  'permission_change',
  'session_revoke',
  'session_force_logout',
  'fraud_signal',
  'threat_alert',
  'rate_limit',
  'bot_challenge',
  'file_upload_rejected',
  'consent_updated',
  'data_export_requested',
  'data_deletion_requested',
  'high_risk_action',
  'security_policy_updated',
] as const;

export type SecurityEventType = (typeof SECURITY_EVENT_TYPES)[number];

export const SECURITY_SEVERITIES = ['info', 'low', 'medium', 'high', 'critical'] as const;
export type SecuritySeverity = (typeof SECURITY_SEVERITIES)[number];

export const FRAUD_SIGNAL_TYPES = [
  'coupon_abuse',
  'referral_abuse',
  'fake_order',
  'multiple_accounts',
  'suspicious_login',
  'payment_fraud',
  'velocity_checkout',
  'velocity_login',
] as const;

export type FraudSignalType = (typeof FRAUD_SIGNAL_TYPES)[number];

export const CONSENT_TYPES = [
  'privacy_policy',
  'terms_of_service',
  'cookie_essential',
  'cookie_analytics',
  'cookie_marketing',
  'email_marketing',
  'sms_marketing',
  'personalization',
] as const;

export type ConsentType = (typeof CONSENT_TYPES)[number];

export const DATA_REQUEST_TYPES = ['export', 'deletion'] as const;
export type DataRequestType = (typeof DATA_REQUEST_TYPES)[number];

/** Central permission catalog — policy source of truth for Security Platform */
export const PERMISSION_CATALOG = [
  { name: 'product:read', module: 'catalog', description: 'View products' },
  { name: 'product:write', module: 'catalog', description: 'Manage products' },
  { name: 'order:read', module: 'orders', description: 'View orders' },
  { name: 'order:write', module: 'orders', description: 'Manage orders' },
  { name: 'inventory:read', module: 'inventory', description: 'View inventory' },
  { name: 'inventory:write', module: 'inventory', description: 'Manage inventory' },
  { name: 'marketing:read', module: 'marketing', description: 'View marketing' },
  { name: 'marketing:write', module: 'marketing', description: 'Manage marketing' },
  { name: 'analytics:read', module: 'analytics', description: 'View analytics' },
  { name: 'analytics:write', module: 'analytics', description: 'Create and manage reports, insights, and alerts' },
  { name: 'analytics:manage', module: 'analytics', description: 'Manage forecasts, alert rules, scheduled reports, and aggregation' },
  { name: 'analytics:export', module: 'analytics', description: 'Export analytics' },
  { name: 'ai:use', module: 'ai', description: 'Use AI features' },
  { name: 'seo:manage', module: 'seo', description: 'Manage SEO' },
  { name: 'cms:publish', module: 'cms', description: 'Publish CMS content' },
  { name: 'security:manage', module: 'security', description: 'Manage security platform' },
  { name: 'security:read', module: 'security', description: 'View security dashboards' },
  { name: 'security:write', module: 'security', description: 'Update security policies' },
  { name: 'fraud:read', module: 'security', description: 'View fraud signals' },
  { name: 'fraud:write', module: 'security', description: 'Resolve fraud signals' },
  { name: 'compliance:read', module: 'security', description: 'View compliance center' },
  { name: 'compliance:write', module: 'security', description: 'Process DSAR requests' },
] as const;

export const DEFAULT_FILE_POLICY = {
  maxBytes: 52_428_800,
  allowedMime: [
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/gif',
    'image/svg+xml',
    'video/mp4',
    'video/webm',
    'video/quicktime',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  ],
  requireSignedUrl: true,
  // Default off so media uploads work without an external scanner / migrations.
  virusScanHook: false,
} as const;

export const RISK_THRESHOLDS = {
  low: 30,
  medium: 50,
  high: 75,
  block: 90,
} as const;

export const SECURITY_REDIS_PREFIX = 'sec:';
