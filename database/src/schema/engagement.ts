import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  uuid,
  index,
  uniqueIndex,
  timestamp,
  date,
  numeric,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { id, timestamps, softDelete } from './_shared';
import { users } from './auth';
import { products } from './catalog';

export const reviews = pgTable(
  'reviews',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    orderId: uuid('order_id'),
    rating: integer('rating').notNull(),
    title: varchar('title', { length: 255 }),
    comment: text('comment').notNull(),
    isVerifiedPurchase: boolean('is_verified_purchase').notNull().default(false),
    isAnonymous: boolean('is_anonymous').notNull().default(false),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_reviews_product').on(table.productId),
    index('idx_reviews_user').on(table.userId),
    index('idx_reviews_status').on(table.status),
    index('idx_reviews_product_status').on(table.productId, table.status),
  ],
);

export const reviewImages = pgTable(
  'review_images',
  {
    id: id(),
    reviewId: uuid('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    url: text('url').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [index('idx_review_images_review').on(table.reviewId)],
);

export const reviewVotes = pgTable(
  'review_votes',
  {
    id: id(),
    reviewId: uuid('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    isHelpful: boolean('is_helpful').notNull(),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_review_vote_user').on(table.reviewId, table.userId),
    index('idx_review_votes_review').on(table.reviewId),
  ],
);

export const reviewReports = pgTable(
  'review_reports',
  {
    id: id(),
    reviewId: uuid('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    reason: text('reason').notNull(),
    createdAt: timestamps.createdAt,
  },
  (table) => [index('idx_review_reports_review').on(table.reviewId)],
);

export const productQuestions = pgTable(
  'product_questions',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    question: text('question').notNull(),
    status: varchar('status', { length: 20 }).notNull().default('pending'),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_product_questions_product').on(table.productId)],
);

export const productAnswers = pgTable(
  'product_answers',
  {
    id: id(),
    questionId: uuid('question_id')
      .notNull()
      .references(() => productQuestions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id').references(() => users.id),
    adminUserId: uuid('admin_user_id'),
    answer: text('answer').notNull(),
    isOfficial: boolean('is_official').notNull().default(false),
    ...timestamps,
  },
  (table) => [index('idx_product_answers_question').on(table.questionId)],
);

export const notifications = pgTable('notifications', {
  id: id(),
  title: varchar('title', { length: 255 }).notNull(),
  message: text('message').notNull(),
  type: varchar('type', { length: 50 }).notNull(),
  linkUrl: text('link_url'),
  ...timestamps,
});

export const userNotifications = pgTable(
  'user_notifications',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    notificationId: uuid('notification_id').references(() => notifications.id),
    title: varchar('title', { length: 255 }).notNull(),
    message: text('message').notNull(),
    type: varchar('type', { length: 50 }).notNull(),
    linkUrl: text('link_url'),
    isRead: boolean('is_read').notNull().default(false),
    readAt: timestamp('read_at', { withTimezone: true }),
    deletedAt: timestamp('deleted_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_user_notifications_user').on(table.userId),
    index('idx_user_notifications_read').on(table.userId, table.isRead),
    index('idx_user_notifications_inbox').on(table.userId, table.createdAt),
  ],
);

export const reviewsRelations = relations(reviews, ({ one, many }) => ({
  product: one(products, { fields: [reviews.productId], references: [products.id] }),
  user: one(users, { fields: [reviews.userId], references: [users.id] }),
  images: many(reviewImages),
}));
