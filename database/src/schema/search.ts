import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  uuid,
  jsonb,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { id, timestamps } from './_shared';

export const searchSynonyms = pgTable(
  'search_synonyms',
  {
    id: id(),
    term: varchar('term', { length: 255 }).notNull().unique(),
    synonyms: jsonb('synonyms').notNull().default([]),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [index('idx_search_synonyms_term').on(table.term)],
);

export const searchStopWords = pgTable(
  'search_stop_words',
  {
    id: id(),
    word: varchar('word', { length: 100 }).notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_search_stop_words_word').on(table.word)],
);

export const searchRules = pgTable(
  'search_rules',
  {
    id: id(),
    ruleType: varchar('rule_type', { length: 30 }).notNull(),
    queryPattern: varchar('query_pattern', { length: 255 }),
    entityType: varchar('entity_type', { length: 50 }),
    entityId: uuid('entity_id'),
    boostScore: integer('boost_score').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    isActive: boolean('is_active').notNull().default(true),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('idx_search_rules_type').on(table.ruleType, table.isActive),
    index('idx_search_rules_query').on(table.queryPattern),
  ],
);

export const searchIndexJobs = pgTable(
  'search_index_jobs',
  {
    id: id(),
    indexName: varchar('index_name', { length: 50 }).notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    documentsCount: integer('documents_count').notNull().default(0),
    errorMessage: text('error_message'),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('idx_search_index_jobs_status').on(table.status, table.createdAt)],
);

export const searchLogs = pgTable(
  'search_logs',
  {
    id: id(),
    query: varchar('query', { length: 255 }).notNull(),
    userId: uuid('user_id'),
    sessionId: varchar('session_id', { length: 100 }),
    resultCount: integer('result_count').notNull().default(0),
    latencyMs: integer('latency_ms'),
    filters: jsonb('filters').default({}),
    source: varchar('source', { length: 30 }).notNull().default('web'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_search_logs_query').on(table.query),
    index('idx_search_logs_created').on(table.createdAt),
  ],
);

export const searchSyncQueue = pgTable(
  'search_sync_queue',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    action: varchar('action', { length: 20 }).notNull().default('upsert'),
    source: varchar('source', { length: 50 }),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    attempts: integer('attempts').notNull().default(0),
    errorMessage: text('error_message'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_search_sync_queue_pending').on(table.status, table.createdAt),
    index('idx_search_sync_queue_entity').on(table.entityType, table.entityId),
  ],
);
