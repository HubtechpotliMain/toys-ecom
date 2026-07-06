import {
  pgTable,
  varchar,
  text,
  boolean,
  integer,
  uuid,
  timestamp,
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
import { id, timestamps, softDelete } from './_shared';

export const banners = pgTable(
  'banners',
  {
    id: id(),
    title: varchar('title', { length: 255 }).notNull(),
    imageUrl: text('image_url').notNull(),
    mobileImageUrl: text('mobile_image_url'),
    linkUrl: text('link_url'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_banners_active').on(table.isActive, table.sortOrder)],
);

export const heroSections = pgTable('hero_sections', {
  id: id(),
  title: varchar('title', { length: 255 }).notNull(),
  subtitle: text('subtitle'),
  imageUrl: text('image_url'),
  videoUrl: text('video_url'),
  ctaText: varchar('cta_text', { length: 100 }),
  ctaLink: text('cta_link'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps,
  ...softDelete,
});

export const homepageSections = pgTable('homepage_sections', {
  id: id(),
  type: varchar('type', { length: 50 }).notNull(),
  title: varchar('title', { length: 255 }),
  config: text('config').notNull().default('{}'),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps,
  ...softDelete,
});

export const blogs = pgTable(
  'blogs',
  {
    id: id(),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    content: text('content').notNull(),
    excerpt: varchar('excerpt', { length: 500 }),
    coverImageUrl: text('cover_image_url'),
    authorName: varchar('author_name', { length: 100 }),
    isPublished: boolean('is_published').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_blogs_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_blogs_published').on(table.isPublished, table.publishedAt),
  ],
);

export const blogTags = pgTable(
  'blog_tags',
  {
    id: id(),
    blogId: uuid('blog_id')
      .notNull()
      .references(() => blogs.id, { onDelete: 'cascade' }),
    tagId: uuid('tag_id')
      .notNull()
      .references(() => tags.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (table) => [uniqueIndex('uq_blog_tag').on(table.blogId, table.tagId)],
);

export const faqs = pgTable('faqs', {
  id: id(),
  question: varchar('question', { length: 500 }).notNull(),
  answer: text('answer').notNull(),
  category: varchar('category', { length: 100 }),
  sortOrder: integer('sort_order').notNull().default(0),
  isActive: boolean('is_active').notNull().default(true),
  ...timestamps,
  ...softDelete,
});

export const seoMetadata = pgTable(
  'seo_metadata',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id'),
    path: varchar('path', { length: 500 }),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    canonicalUrl: text('canonical_url'),
    ogTitle: varchar('og_title', { length: 255 }),
    ogDescription: text('og_description'),
    ogImageUrl: text('og_image_url'),
    robots: varchar('robots', { length: 100 }).default('index,follow'),
    schemaMarkup: text('schema_markup'),
    ...timestamps,
  },
  (table) => [
    index('idx_seo_entity').on(table.entityType, table.entityId),
    uniqueIndex('uq_seo_path').on(table.path),
  ],
);

export const redirects = pgTable(
  'redirects',
  {
    id: id(),
    fromPath: varchar('from_path', { length: 500 }).notNull().unique(),
    toPath: varchar('to_path', { length: 500 }).notNull(),
    statusCode: integer('status_code').notNull().default(301),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [index('idx_redirects_from').on(table.fromPath)],
);

export const newsletterSubscribers = pgTable(
  'newsletter_subscribers',
  {
    id: id(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    isActive: boolean('is_active').notNull().default(true),
    subscribedAt: timestamp('subscribed_at', { withTimezone: true }).notNull().defaultNow(),
    unsubscribedAt: timestamp('unsubscribed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [index('idx_newsletter_email').on(table.email)],
);

export const contacts = pgTable('contacts', {
  id: id(),
  name: varchar('name', { length: 100 }).notNull(),
  email: varchar('email', { length: 255 }).notNull(),
  subject: varchar('subject', { length: 255 }).notNull(),
  message: text('message').notNull(),
  status: varchar('status', { length: 20 }).notNull().default('new'),
  ...timestamps,
});

import { tags } from './catalog';

export const blogsRelations = relations(blogs, ({ many }) => ({
  tags: many(blogTags),
}));
