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
  date,
  index,
  uniqueIndex,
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
    correlationId: varchar('correlation_id', { length: 64 }),
    provider: varchar('provider', { length: 40 }),
    module: varchar('module', { length: 50 }),
    feature: varchar('feature', { length: 80 }),
    latencyMs: integer('latency_ms'),
    userId: uuid('user_id'),
    status: varchar('status', { length: 20 }).default('success'),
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

/** Phase 10.1 — Provider registry (secrets stay in env). */
export const aiProviders = pgTable('ai_providers', {
  id: id(),
  code: varchar('code', { length: 40 }).notNull().unique(),
  name: varchar('name', { length: 100 }).notNull(),
  priority: integer('priority').notNull().default(100),
  isEnabled: boolean('is_enabled').notNull().default(true),
  isDefault: boolean('is_default').notNull().default(false),
  defaultModel: varchar('default_model', { length: 100 }),
  config: jsonb('config').notNull().default({}),
  ...timestamps,
});

export const aiPromptTemplates = pgTable(
  'ai_prompt_templates',
  {
    id: id(),
    slug: varchar('slug', { length: 100 }).notNull().unique(),
    name: varchar('name', { length: 150 }).notNull(),
    module: varchar('module', { length: 50 }).notNull(),
    description: text('description'),
    status: varchar('status', { length: 20 }).notNull().default('active'),
    createdBy: uuid('created_by'),
    updatedBy: uuid('updated_by'),
    ...timestamps,
  },
  (table) => [
    index('idx_ai_prompt_templates_module').on(table.module),
    index('idx_ai_prompt_templates_status').on(table.status),
  ],
);

export const aiPromptVersions = pgTable(
  'ai_prompt_versions',
  {
    id: id(),
    templateId: uuid('template_id')
      .notNull()
      .references(() => aiPromptTemplates.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('draft'),
    systemPrompt: text('system_prompt').notNull(),
    userPromptTemplate: text('user_prompt_template').notNull(),
    variables: jsonb('variables').notNull().default([]),
    temperature: numeric('temperature', { precision: 3, scale: 2 }).notNull().default('0.40'),
    maxTokens: integer('max_tokens').default(1024),
    model: varchar('model', { length: 100 }),
    provider: varchar('provider', { length: 40 }),
    responseFormat: varchar('response_format', { length: 20 }).notNull().default('json'),
    createdBy: uuid('created_by'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('idx_ai_prompt_versions_template').on(table.templateId, table.status)],
);

export const aiRequestLogs = pgTable(
  'ai_request_logs',
  {
    id: id(),
    correlationId: varchar('correlation_id', { length: 64 }).notNull(),
    module: varchar('module', { length: 50 }).notNull(),
    feature: varchar('feature', { length: 80 }).notNull(),
    promptTemplateId: uuid('prompt_template_id').references(() => aiPromptTemplates.id),
    promptVersionId: uuid('prompt_version_id').references(() => aiPromptVersions.id),
    promptSlug: varchar('prompt_slug', { length: 100 }),
    promptVersion: integer('prompt_version'),
    provider: varchar('provider', { length: 40 }).notNull(),
    model: varchar('model', { length: 100 }),
    status: varchar('status', { length: 20 }).notNull(),
    latencyMs: integer('latency_ms'),
    promptTokens: integer('prompt_tokens'),
    completionTokens: integer('completion_tokens'),
    totalTokens: integer('total_tokens'),
    estimatedCost: numeric('estimated_cost', { precision: 12, scale: 6 }),
    cacheHit: boolean('cache_hit').notNull().default(false),
    requestHash: varchar('request_hash', { length: 64 }),
    sanitizedRequest: text('sanitized_request'),
    response: text('response'),
    error: text('error'),
    userId: uuid('user_id'),
    metadata: jsonb('metadata').notNull().default({}),
    createdAt: timestamps.createdAt,
  },
  (table) => [
    index('idx_ai_request_logs_created').on(table.createdAt),
    index('idx_ai_request_logs_module').on(table.module, table.createdAt),
    index('idx_ai_request_logs_provider').on(table.provider, table.createdAt),
    index('idx_ai_request_logs_correlation').on(table.correlationId),
    index('idx_ai_request_logs_status').on(table.status),
  ],
);

export const aiJobs = pgTable(
  'ai_jobs',
  {
    id: id(),
    jobType: varchar('job_type', { length: 50 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    priority: integer('priority').notNull().default(100),
    module: varchar('module', { length: 50 }).notNull(),
    feature: varchar('feature', { length: 80 }).notNull(),
    promptSlug: varchar('prompt_slug', { length: 100 }),
    payload: jsonb('payload').notNull().default({}),
    result: jsonb('result'),
    progress: integer('progress').notNull().default(0),
    totalItems: integer('total_items').notNull().default(1),
    processedItems: integer('processed_items').notNull().default(0),
    failedItems: integer('failed_items').notNull().default(0),
    attempts: integer('attempts').notNull().default(0),
    maxAttempts: integer('max_attempts').notNull().default(3),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    error: text('error'),
    deadLetterReason: text('dead_letter_reason'),
    correlationId: varchar('correlation_id', { length: 64 }),
    createdBy: uuid('created_by'),
    metadata: jsonb('metadata').notNull().default({}),
    ...timestamps,
  },
  (table) => [
    index('idx_ai_jobs_status').on(table.status, table.createdAt),
    index('idx_ai_jobs_type').on(table.jobType),
    index('idx_ai_jobs_created_by').on(table.createdBy),
  ],
);

export const aiCostDaily = pgTable(
  'ai_cost_daily',
  {
    id: id(),
    day: date('day').notNull(),
    module: varchar('module', { length: 50 }).notNull(),
    provider: varchar('provider', { length: 40 }).notNull(),
    requests: integer('requests').notNull().default(0),
    tokens: integer('tokens').notNull().default(0),
    cost: numeric('cost', { precision: 12, scale: 6 }).notNull().default('0'),
    cacheHits: integer('cache_hits').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    index('idx_ai_cost_daily_day').on(table.day),
    uniqueIndex('ai_cost_daily_day_module_provider').on(table.day, table.module, table.provider),
  ],
);
