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

/** Document 018 Phase completion — OAuth, ABAC, alerts, secrets metadata, pen-test */

export const oauthIdentities = pgTable(
  'oauth_identities',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: varchar('provider', { length: 40 }).notNull(),
    providerUserId: varchar('provider_user_id', { length: 255 }).notNull(),
    email: varchar('email', { length: 255 }),
    displayName: varchar('display_name', { length: 255 }),
    avatarUrl: text('avatar_url'),
    accessTokenEnc: text('access_token_enc'),
    refreshTokenEnc: text('refresh_token_enc'),
    rawProfile: jsonb('raw_profile').$type<Record<string, unknown>>().notNull().default({}),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_oauth_provider_user').on(table.provider, table.providerUserId),
    index('idx_oauth_user').on(table.userId),
  ],
);

export const magicLinkTokens = pgTable(
  'magic_link_tokens',
  {
    id: id(),
    email: varchar('email', { length: 255 }).notNull(),
    tokenHash: varchar('token_hash', { length: 128 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    usedAt: timestamp('used_at', { withTimezone: true }),
    ipAddress: varchar('ip_address', { length: 45 }),
    userAgent: text('user_agent'),
    ...timestamps,
  },
  (table) => [
    index('idx_magic_link_email').on(table.email),
    uniqueIndex('uq_magic_link_hash').on(table.tokenHash),
  ],
);

export const abacPolicies = pgTable(
  'abac_policies',
  {
    id: id(),
    slug: varchar('slug', { length: 80 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    resource: varchar('resource', { length: 80 }).notNull(),
    action: varchar('action', { length: 80 }).notNull(),
    effect: varchar('effect', { length: 20 }).notNull().default('allow'),
    conditions: jsonb('conditions').$type<Record<string, unknown>>().notNull().default({}),
    priority: integer('priority').notNull().default(100),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_abac_policies_slug').on(table.slug)],
);

export const securityAlertChannels = pgTable(
  'security_alert_channels',
  {
    id: id(),
    name: varchar('name', { length: 80 }).notNull(),
    channelType: varchar('channel_type', { length: 40 }).notNull(),
    config: jsonb('config').$type<Record<string, unknown>>().notNull().default({}),
    minSeverity: varchar('min_severity', { length: 20 }).notNull().default('high'),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_security_alert_channels_name').on(table.name)],
);

export const securitySecretsMeta = pgTable(
  'security_secrets_meta',
  {
    id: id(),
    keyName: varchar('key_name', { length: 120 }).notNull(),
    description: text('description'),
    ciphertext: text('ciphertext').notNull(),
    rotatedAt: timestamp('rotated_at', { withTimezone: true }),
    createdBy: uuid('created_by').references(() => adminUsers.id),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_security_secrets_key').on(table.keyName)],
);

export const securityPenTestItems = pgTable(
  'security_pen_test_items',
  {
    id: id(),
    category: varchar('category', { length: 80 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    owaspId: varchar('owasp_id', { length: 40 }),
    status: varchar('status', { length: 30 }).notNull().default('pending'),
    notes: text('notes'),
    lastCheckedAt: timestamp('last_checked_at', { withTimezone: true }),
    checkedBy: uuid('checked_by').references(() => adminUsers.id),
    ...timestamps,
  },
  (table) => [index('idx_pen_test_status').on(table.status)],
);
