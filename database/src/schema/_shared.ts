import { integer, jsonb, timestamp, uuid } from 'drizzle-orm/pg-core';

export const id = () => uuid('id').primaryKey().defaultRandom();

export const timestamps = {
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
};

export const softDelete = {
  deletedAt: timestamp('deleted_at', { withTimezone: true }),
};

/** Nullable admin user refs — FK added at table level where needed */
export const auditColumns = {
  createdBy: uuid('created_by'),
  updatedBy: uuid('updated_by'),
  deletedBy: uuid('deleted_by'),
};

export const versionColumn = {
  version: integer('version').notNull().default(1),
};

export const metadataColumn = {
  metadata: jsonb('metadata').notNull().default({}),
};
