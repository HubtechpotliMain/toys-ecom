import {
  pgTable,
  varchar,
  text,
  integer,
  boolean,
  jsonb,
  timestamp,
  uuid,
  index,
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { users, adminUsers } from './auth';

/** Document 018 — Enterprise Security & Compliance Platform */

export const securityEvents = pgTable(
  'security_events',
  {
    id: id(),
    eventType: varchar('event_type', { length: 80 }).notNull(),
    severity: varchar('severity', { length: 20 }).notNull().default('info'),
    actorType: varchar('actor_type', { length: 30 }),
    actorId: varchar('actor_id', { length: 36 }),
    targetType: varchar('target_type', { length: 50 }),
    targetId: varchar('target_id', { length: 36 }),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    requestId: varchar('request_id', { length: 64 }),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [
    index('idx_security_events_type').on(table.eventType),
    index('idx_security_events_severity').on(table.severity),
    index('idx_security_events_created').on(table.createdAt),
  ],
);

export const securityFraudSignals = pgTable(
  'security_fraud_signals',
  {
    id: id(),
    signalType: varchar('signal_type', { length: 80 }).notNull(),
    riskScore: integer('risk_score').notNull().default(0),
    status: varchar('status', { length: 30 }).notNull().default('open'),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    orderId: uuid('order_id'),
    ipAddress: varchar('ip_address', { length: 45 }),
    details: jsonb('details').$type<Record<string, unknown>>().notNull().default({}),
    resolvedAt: timestamp('resolved_at', { withTimezone: true }),
    resolvedBy: uuid('resolved_by').references(() => adminUsers.id),
    ...timestamps,
  },
  (table) => [
    index('idx_security_fraud_status').on(table.status),
    index('idx_security_fraud_user').on(table.userId),
    index('idx_security_fraud_type').on(table.signalType),
  ],
);

export const securityThreatAlerts = pgTable(
  'security_threat_alerts',
  {
    id: id(),
    alertType: varchar('alert_type', { length: 80 }).notNull(),
    severity: varchar('severity', { length: 20 }).notNull().default('medium'),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description'),
    status: varchar('status', { length: 30 }).notNull().default('open'),
    source: varchar('source', { length: 80 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
    acknowledgedBy: uuid('acknowledged_by').references(() => adminUsers.id),
    ...timestamps,
  },
  (table) => [
    index('idx_security_threats_status').on(table.status),
    index('idx_security_threats_severity').on(table.severity),
  ],
);

export const securityConsentRecords = pgTable(
  'security_consent_records',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'cascade' }),
    guestId: varchar('guest_id', { length: 255 }),
    consentType: varchar('consent_type', { length: 50 }).notNull(),
    granted: boolean('granted').notNull().default(false),
    version: varchar('version', { length: 40 }).notNull().default('1.0'),
    source: varchar('source', { length: 80 }),
    ipAddress: varchar('ip_address', { length: 45 }),
    metadata: jsonb('metadata').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [
    index('idx_security_consent_user').on(table.userId),
    index('idx_security_consent_type').on(table.consentType),
  ],
);

export const securityDataRequests = pgTable(
  'security_data_requests',
  {
    id: id(),
    userId: uuid('user_id').references(() => users.id, { onDelete: 'set null' }),
    email: varchar('email', { length: 255 }).notNull(),
    requestType: varchar('request_type', { length: 40 }).notNull(),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    payload: jsonb('payload').$type<Record<string, unknown>>().notNull().default({}),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    processedBy: uuid('processed_by').references(() => adminUsers.id),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('idx_security_data_req_status').on(table.status),
    index('idx_security_data_req_user').on(table.userId),
  ],
);

export const securityPolicies = pgTable(
  'security_policies',
  {
    id: id(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    category: varchar('category', { length: 50 }).notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_security_policies_slug').on(table.slug)],
);

export const securityIpReputation = pgTable(
  'security_ip_reputation',
  {
    id: id(),
    ipAddress: varchar('ip_address', { length: 45 }).notNull(),
    score: integer('score').notNull().default(0),
    hits: integer('hits').notNull().default(1),
    lastSeenAt: timestamp('last_seen_at', { withTimezone: true }).notNull().defaultNow(),
    reason: varchar('reason', { length: 120 }),
    blocked: boolean('blocked').notNull().default(false),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_security_ip').on(table.ipAddress)],
);
