import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  uuid,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';

export const apiKeys = pgTable(
  'api_keys',
  {
    id: id(),
    name: varchar('name', { length: 100 }).notNull(),
    keyHash: varchar('key_hash', { length: 255 }).notNull().unique(),
    prefix: varchar('prefix', { length: 10 }).notNull(),
    permissions: text('permissions').notNull().default('[]'),
    isActive: boolean('is_active').notNull().default(true),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    lastUsedAt: timestamp('last_used_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_api_keys_prefix').on(table.prefix)],
);

export const rateLimitRules = pgTable('rate_limit_rules', {
  id: id(),
  name: varchar('name', { length: 100 }).notNull().unique(),
  path: varchar('path', { length: 255 }).notNull(),
  method: varchar('method', { length: 10 }).notNull().default('*'),
  limit: integer('limit').notNull(),
  windowSeconds: integer('window_seconds').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps,
});
