import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  numeric,
  uuid,
  jsonb,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';
import { users } from './auth';
import { products } from './catalog';

export const aiGeneratedContent = pgTable(
  'ai_generated_content',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    contentType: varchar('content_type', { length: 50 }).notNull(),
    content: text('content').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    promptVersion: varchar('prompt_version', { length: 20 }),
    model: varchar('model', { length: 50 }),
    tokenCount: integer('token_count'),
    approvedBy: uuid('approved_by'),
    approvedAt: timestamp('approved_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_ai_generated_entity').on(table.entityType, table.entityId),
    index('idx_ai_generated_status').on(table.status),
  ],
);

export const aiProductDescriptions = pgTable(
  'ai_product_descriptions',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    version: integer('version').notNull().default(1),
    description: text('description').notNull(),
    model: varchar('model', { length: 50 }),
    promptVersion: varchar('prompt_version', { length: 20 }),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    ...timestamps,
  },
  (table) => [index('idx_ai_product_descriptions_product').on(table.productId)],
);

export const aiSeoHistory = pgTable(
  'ai_seo_history',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    model: varchar('model', { length: 50 }),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    ...timestamps,
  },
  (table) => [index('idx_ai_seo_history_entity').on(table.entityType, table.entityId)],
);

export const aiRecommendations = pgTable(
  'ai_recommendations',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    score: numeric('score', { precision: 8, scale: 4 }).notNull(),
    algorithm: varchar('algorithm', { length: 50 }).notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_ai_recommendations_user').on(table.userId),
    index('idx_ai_recommendations_product').on(table.productId),
  ],
);

export const aiSearchLogs = pgTable(
  'ai_search_logs',
  {
    id: id(),
    query: text('query').notNull(),
    parsedIntent: jsonb('parsed_intent').notNull().default({}),
    resultCount: integer('result_count').notNull().default(0),
    userId: uuid('user_id').references(() => users.id),
    latencyMs: integer('latency_ms'),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index('idx_ai_search_logs_created').on(table.createdAt),
    index('idx_ai_search_logs_user').on(table.userId),
  ],
);

export const aiPromptHistory = pgTable(
  'ai_prompt_history',
  {
    id: id(),
    promptTemplateId: varchar('prompt_template_id', { length: 100 }),
    request: text('request').notNull(),
    response: text('response'),
    tokens: integer('tokens'),
    cost: numeric('cost', { precision: 10, scale: 6 }),
    model: varchar('model', { length: 50 }),
    ...timestamps,
  },
  (table) => [index('idx_ai_prompt_history_created').on(table.createdAt)],
);

export const aiEmbeddingsMetadata = pgTable(
  'ai_embeddings_metadata',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    model: varchar('model', { length: 50 }).notNull(),
    vectorId: varchar('vector_id', { length: 255 }).notNull(),
    indexedAt: timestamp('indexed_at', { withTimezone: true }).notNull().defaultNow(),
    ...timestamps,
  },
  (table) => [
    index('idx_ai_embeddings_entity').on(table.entityType, table.entityId),
    index('idx_ai_embeddings_vector').on(table.vectorId),
  ],
);

export const aiCache = pgTable(
  'ai_cache',
  {
    id: id(),
    cacheKey: varchar('cache_key', { length: 255 }).notNull().unique(),
    response: text('response').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    ...timestamps,
  },
  (table) => [index('idx_ai_cache_expires').on(table.expiresAt)],
);
