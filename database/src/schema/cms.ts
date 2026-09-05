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
  uniqueIndex,
  index,
} from 'drizzle-orm/pg-core';
import { relations, sql } from 'drizzle-orm';
import { id, timestamps, softDelete } from './_shared';
import { brands, categories, collections, tags } from './catalog';

// ─── Content Section Types ───────────────────────────────────────────────────

export const SECTION_TYPES = [
  'HERO_BANNER',
  'IMAGE_CARD_CAROUSEL',
  'CATEGORY_CAROUSEL',
  'COLLECTION_CAROUSEL',
  'BRAND_CAROUSEL',
  'PRODUCT_CAROUSEL',
  'SHOP_BY_AGE',
  'SHOP_BY_GENDER',
  'SHOP_BY_OCCASION',
  'PROMO_BANNER',
  'EDITORIAL_BANNER',
  'PRODUCT_GRID',
  'TRENDING_PRODUCTS',
  'FLASH_SALE',
  'RECOMMENDED_PRODUCTS',
] as const;

export type SectionType = (typeof SECTION_TYPES)[number];

export const SECTION_STATUSES = ['draft', 'published', 'scheduled', 'expired', 'disabled'] as const;
export type SectionStatus = (typeof SECTION_STATUSES)[number];

export const SECTION_PLACEMENTS = [
  'homepage',
  'category_page',
  'collection_page',
  'brand_page',
  'search_page',
  'custom',
] as const;
export type SectionPlacement = (typeof SECTION_PLACEMENTS)[number];

export const DESTINATION_TYPES = [
  'category',
  'subcategory',
  'collection',
  'brand',
  'age_group',
  'product',
  'search',
  'campaign',
  'internal_url',
  'external_url',
] as const;
export type DestinationType = (typeof DESTINATION_TYPES)[number];

// ─── Content Sections ────────────────────────────────────────────────────────

export const contentSections = pgTable(
  'content_sections',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    type: varchar('type', { length: 64 }).notNull(),
    title: varchar('title', { length: 255 }),
    subtitle: varchar('subtitle', { length: 500 }),
    description: text('description'),
    placement: varchar('placement', { length: 64 }).notNull().default('homepage'),
    status: varchar('status', { length: 30 }).notNull().default('draft'),
    sortOrder: integer('sort_order').notNull().default(0),
    startAt: timestamp('start_at', { withTimezone: true }),
    endAt: timestamp('end_at', { withTimezone: true }),
    config: jsonb('config').notNull().default({}),
    backgroundStyle: jsonb('background_style').notNull().default({}),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_content_sections_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_content_sections_placement_status').on(table.placement, table.status, table.sortOrder),
    index('idx_content_sections_type').on(table.type),
    index('idx_content_sections_schedule').on(table.startAt, table.endAt),
  ],
);

export const contentSectionItems = pgTable(
  'content_section_items',
  {
    id: id(),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => contentSections.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }),
    subtitle: varchar('subtitle', { length: 500 }),
    badge: varchar('badge', { length: 100 }),
    imageUrl: text('image_url'),
    mobileImageUrl: text('mobile_image_url'),
    imageAssetId: uuid('image_asset_id'),
    mobileImageAssetId: uuid('mobile_image_asset_id'),
    destinationType: varchar('destination_type', { length: 30 }),
    destinationId: uuid('destination_id'),
    customUrl: text('custom_url'),
    openInNewTab: boolean('open_in_new_tab').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    metadata: jsonb('metadata').notNull().default({}),
    ...timestamps,
  },
  (table) => [
    index('idx_content_section_items_section_order').on(table.sectionId, table.sortOrder),
    index('idx_content_section_items_active').on(table.sectionId, table.isActive),
    index('idx_content_section_items_dest').on(table.destinationType, table.destinationId),
  ],
);

export const contentSectionsRelations = relations(contentSections, ({ many }) => ({
  items: many(contentSectionItems),
}));

export const contentSectionItemsRelations = relations(contentSectionItems, ({ one }) => ({
  section: one(contentSections, {
    fields: [contentSectionItems.sectionId],
    references: [contentSections.id],
  }),
}));

/** @deprecated Legacy flat banners — prefer banner_slots + banner_items */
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

/** Announcement bar items — admin-managed text/link strips shown above the header */
export const announcementItems = pgTable(
  'announcement_items',
  {
    id: id(),
    message: varchar('message', { length: 255 }).notNull(),
    linkUrl: text('link_url'),
    openInNewTab: boolean('open_in_new_tab').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_announcement_items_active_order').on(table.isActive, table.sortOrder),
    // One live announcement per normalised message (migration 0078). The boot
    // seed and the admin create path both used to be able to duplicate rows.
    uniqueIndex('uq_announcement_items_live_message')
      .on(sql`lower(btrim(${table.message}))`)
      .where(sql`deleted_at IS NULL`),
  ],
);

/** Homepage banner slot (position + layout + train sync). Items hold creatives. */
export const bannerSlots = pgTable(
  'banner_slots',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    position: varchar('position', { length: 64 }).notNull().default('hero'),
    customPosition: integer('custom_position'),
    layout: varchar('layout', { length: 32 }).notNull().default('single'),
    priority: integer('priority').notNull().default(0),
    sortOrder: integer('sort_order').notNull().default(0),
    status: varchar('status', { length: 20 }).notNull().default('active'),
    enableTrainSync: boolean('enable_train_sync').notNull().default(false),
    delayAfterTrainMs: integer('delay_after_train_ms').notNull().default(0),
    sliderSettings: jsonb('slider_settings').notNull().default({}),
    deviceVisibility: jsonb('device_visibility')
      .notNull()
      .default({ desktop: true, tablet: true, mobile: true }),
    displayRules: jsonb('display_rules').notNull().default({}),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_banner_slots_status_position').on(table.status, table.position, table.sortOrder),
    index('idx_banner_slots_priority').on(table.priority),
  ],
);

export const bannerItems = pgTable(
  'banner_items',
  {
    id: id(),
    slotId: uuid('slot_id')
      .notNull()
      .references(() => bannerSlots.id, { onDelete: 'cascade' }),
    title: varchar('title', { length: 255 }),
    subtitle: varchar('subtitle', { length: 500 }),
    description: text('description'),
    badge: varchar('badge', { length: 100 }),
    offerTag: varchar('offer_tag', { length: 100 }),
    discountLabel: varchar('discount_label', { length: 100 }),
    desktopImageUrl: text('desktop_image_url').notNull(),
    tabletImageUrl: text('tablet_image_url'),
    mobileImageUrl: text('mobile_image_url'),
    desktopAssetId: uuid('desktop_asset_id'),
    tabletAssetId: uuid('tablet_asset_id'),
    mobileAssetId: uuid('mobile_asset_id'),
    button1Text: varchar('button1_text', { length: 100 }),
    button1Link: text('button1_link'),
    button2Text: varchar('button2_text', { length: 100 }),
    button2Link: text('button2_link'),
    linkType: varchar('link_type', { length: 32 }).notNull().default('custom'),
    linkTargetId: uuid('link_target_id'),
    linkUrl: text('link_url'),
    openInNewTab: boolean('open_in_new_tab').notNull().default(false),
    textColor: varchar('text_color', { length: 32 }),
    overlayColor: varchar('overlay_color', { length: 32 }),
    overlayOpacity: numeric('overlay_opacity', { precision: 4, scale: 2 }).default('0.35'),
    textAlign: varchar('text_align', { length: 20 }).default('center'),
    verticalAlign: varchar('vertical_align', { length: 20 }).default('center'),
    ctaStyle: varchar('cta_style', { length: 32 }).default('primary'),
    animation: varchar('animation', { length: 32 }).default('fade'),
    sortOrder: integer('sort_order').notNull().default(0),
    status: varchar('status', { length: 20 }).notNull().default('active'),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    impressionCount: integer('impression_count').notNull().default(0),
    clickCount: integer('click_count').notNull().default(0),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_banner_items_slot_order').on(table.slotId, table.sortOrder),
    index('idx_banner_items_status').on(table.status),
  ],
);

export const bannerSlotsRelations = relations(bannerSlots, ({ many }) => ({
  items: many(bannerItems),
}));

export const bannerItemsRelations = relations(bannerItems, ({ one }) => ({
  slot: one(bannerSlots, {
    fields: [bannerItems.slotId],
    references: [bannerSlots.id],
  }),
}));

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

/** Selected categories for a homepage section (e.g. shop_by_category) — no duplicated category data */
export const homepageCategoryItems = pgTable(
  'homepage_category_items',
  {
    id: id(),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => homepageSections.id, { onDelete: 'cascade' }),
    categoryId: uuid('category_id')
      .notNull()
      .references(() => categories.id, { onDelete: 'cascade' }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_homepage_category_items_section_category').on(
      table.sectionId,
      table.categoryId,
    ),
    index('idx_homepage_category_items_section_order').on(table.sectionId, table.sortOrder),
  ],
);

/** Selected brands for homepage Trusted Brands Junction */
export const homepageBrandItems = pgTable(
  'homepage_brand_items',
  {
    id: id(),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => homepageSections.id, { onDelete: 'cascade' }),
    brandId: uuid('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'cascade' }),
    row: integer('row').notNull().default(1),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_homepage_brand_items_section_brand').on(table.sectionId, table.brandId),
    index('idx_homepage_brand_items_section_row').on(table.sectionId, table.row, table.sortOrder),
  ],
);

/** Lifestyle campaign cards for Choose Your Adventure */
export const homepageAdventureItems = pgTable(
  'homepage_adventure_items',
  {
    id: id(),
    sectionId: uuid('section_id')
      .notNull()
      .references(() => homepageSections.id, { onDelete: 'cascade' }),
    desktopImageUrl: text('desktop_image_url'),
    mobileImageUrl: text('mobile_image_url'),
    title: varchar('title', { length: 120 }).notNull(),
    subtitle: varchar('subtitle', { length: 200 }),
    badge: varchar('badge', { length: 40 }),
    ctaLabel: varchar('cta_label', { length: 40 }).notNull().default('Explore'),
    href: text('href'),
    collectionId: uuid('collection_id').references(() => collections.id, { onDelete: 'set null' }),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    overlayOpacity: integer('overlay_opacity').notNull().default(70),
    textPosition: varchar('text_position', { length: 16 }).notNull().default('bottom'),
    accentColor: varchar('accent_color', { length: 32 }),
    ...timestamps,
  },
  (table) => [
    index('idx_homepage_adventure_items_section_order').on(table.sectionId, table.sortOrder),
  ],
);

export const homepageSectionsRelations = relations(homepageSections, ({ many }) => ({
  categoryItems: many(homepageCategoryItems),
  brandItems: many(homepageBrandItems),
  adventureItems: many(homepageAdventureItems),
}));

export const homepageCategoryItemsRelations = relations(homepageCategoryItems, ({ one }) => ({
  section: one(homepageSections, {
    fields: [homepageCategoryItems.sectionId],
    references: [homepageSections.id],
  }),
  category: one(categories, {
    fields: [homepageCategoryItems.categoryId],
    references: [categories.id],
  }),
}));

export const homepageBrandItemsRelations = relations(homepageBrandItems, ({ one }) => ({
  section: one(homepageSections, {
    fields: [homepageBrandItems.sectionId],
    references: [homepageSections.id],
  }),
  brand: one(brands, {
    fields: [homepageBrandItems.brandId],
    references: [brands.id],
  }),
}));

export const homepageAdventureItemsRelations = relations(homepageAdventureItems, ({ one }) => ({
  section: one(homepageSections, {
    fields: [homepageAdventureItems.sectionId],
    references: [homepageSections.id],
  }),
  collection: one(collections, {
    fields: [homepageAdventureItems.collectionId],
    references: [collections.id],
  }),
}));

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
    twitterTitle: varchar('twitter_title', { length: 255 }),
    twitterDescription: text('twitter_description'),
    twitterImage: text('twitter_image'),
    robots: varchar('robots', { length: 100 }).default('index,follow'),
    noindex: boolean('noindex').notNull().default(false),
    nofollow: boolean('nofollow').notNull().default(false),
    schemaMarkup: text('schema_markup'),
    structuredData: jsonb('structured_data'),
    breadcrumbSchema: jsonb('breadcrumb_schema'),
    keywords: text('keywords'),
    author: varchar('author', { length: 255 }),
    lang: varchar('lang', { length: 10 }).default('en'),
    hreflang: jsonb('hreflang'),
    priority: numeric('priority', { precision: 3, scale: 1 }).default('0.5'),
    changeFrequency: varchar('change_frequency', { length: 20 }).default('weekly'),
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
    hitCount: integer('hit_count').notNull().default(0),
    lastHitAt: timestamp('last_hit_at', { withTimezone: true }),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [index('idx_redirects_from').on(table.fromPath)],
);

export const pages = pgTable(
  'pages',
  {
    id: id(),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    content: text('content').notNull().default(''),
    pageType: varchar('page_type', { length: 50 }).notNull().default('custom'),
    status: varchar('status', { length: 30 }).notNull().default('draft'),
    locale: varchar('locale', { length: 10 }).notNull().default('en'),
    blocks: jsonb('blocks').notNull().default([]),
    templateId: uuid('template_id'),
    excerpt: text('excerpt'),
    coverImageUrl: text('cover_image_url'),
    coverAssetId: uuid('cover_asset_id'),
    version: integer('version').notNull().default(1),
    isPublished: boolean('is_published').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    scheduledAt: timestamp('scheduled_at', { withTimezone: true }),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),

    // ── Published snapshot ───────────────────────────────────────────────────
    // The columns above are the DRAFT the admin is editing. These hold the copy
    // the storefront serves, written only by publish(). Before this split the
    // row held one version of the content, so saving an edit had to flip
    // is_published to false to avoid showing half-written text — which silently
    // took live pages off the site the moment anyone opened the editor. Now a
    // draft can be edited freely while the published snapshot keeps serving.
    publishedTitle: varchar('published_title', { length: 255 }),
    publishedContent: text('published_content'),
    publishedBlocks: jsonb('published_blocks'),
    publishedExcerpt: text('published_excerpt'),
    publishedCoverImageUrl: text('published_cover_image_url'),
    publishedMetaTitle: varchar('published_meta_title', { length: 255 }),
    publishedMetaDescription: text('published_meta_description'),
    /** Draft edits exist that are not in the published snapshot. */
    hasUnpublishedChanges: boolean('has_unpublished_changes').notNull().default(false),
    createdBy: uuid('created_by'),
    updatedBy: uuid('updated_by'),
    lockedBy: uuid('locked_by'),
    lockedAt: timestamp('locked_at', { withTimezone: true }),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_pages_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_pages_published').on(table.isPublished),
    index('idx_pages_type_status').on(table.pageType, table.status),
    index('idx_pages_locale').on(table.locale),
  ],
);

export const pageVersions = pgTable(
  'page_versions',
  {
    id: id(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    content: text('content').notNull(),
    blocks: jsonb('blocks').notNull().default([]),
    status: varchar('status', { length: 30 }),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_page_version').on(table.pageId, table.version),
    index('idx_page_versions_page').on(table.pageId),
  ],
);

export const blogVersions = pgTable(
  'blog_versions',
  {
    id: id(),
    blogId: uuid('blog_id')
      .notNull()
      .references(() => blogs.id, { onDelete: 'cascade' }),
    version: integer('version').notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    content: text('content').notNull(),
    createdBy: uuid('created_by'),
    ...timestamps,
  },
  (table) => [
    uniqueIndex('uq_blog_version').on(table.blogId, table.version),
    index('idx_blog_versions_blog').on(table.blogId),
  ],
);

export const policies = pgTable(
  'policies',
  {
    id: id(),
    type: varchar('type', { length: 50 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    content: text('content').notNull(),
    version: integer('version').notNull().default(1),
    isActive: boolean('is_active').notNull().default(true),
    effectiveAt: timestamp('effective_at', { withTimezone: true }),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_policies_slug').on(table.slug).where(sql`deleted_at IS NULL`),
    index('idx_policies_type').on(table.type),
  ],
);

export const sitemapQueue = pgTable(
  'sitemap_queue',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    action: varchar('action', { length: 20 }).notNull().default('upsert'),
    processedAt: timestamp('processed_at', { withTimezone: true }),
    ...timestamps,
  },
  (table) => [
    index('idx_sitemap_queue_pending').on(table.processedAt),
    index('idx_sitemap_queue_entity').on(table.entityType, table.entityId),
  ],
);

export const metaTemplates = pgTable(
  'meta_templates',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull().unique(),
    titleTemplate: varchar('title_template', { length: 500 }).notNull(),
    descriptionTemplate: text('description_template').notNull(),
    ogTitleTemplate: varchar('og_title_template', { length: 500 }),
    ogDescriptionTemplate: text('og_description_template'),
    schemaTemplate: text('schema_template'),
    robotsDefault: varchar('robots_default', { length: 100 }).default('index,follow'),
    priorityDefault: numeric('priority_default', { precision: 3, scale: 1 }).default('0.5'),
    changeFreqDefault: varchar('change_freq_default', { length: 20 }).default('weekly'),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [index('idx_meta_templates_entity').on(table.entityType)],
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

export const blogsRelations = relations(blogs, ({ many }) => ({
  tags: many(blogTags),
}));

// ─── SEO Engine Extended Tables ─────────────────────────────────────────────

export const slugHistory = pgTable(
  'slug_history',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    slug: varchar('slug', { length: 500 }).notNull(),
    redirectedTo: varchar('redirected_to', { length: 500 }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_slug_history_entity').on(table.entityType, table.entityId),
    index('idx_slug_history_slug').on(table.slug),
  ],
);

export const seoAuditLog = pgTable(
  'seo_audit_log',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id'),
    path: varchar('path', { length: 500 }),
    issues: jsonb('issues').notNull().default([]),
    score: integer('score').notNull().default(0),
    auditedAt: timestamp('audited_at', { withTimezone: true }).notNull().defaultNow(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_seo_audit_entity').on(table.entityType, table.entityId),
    index('idx_seo_audit_score').on(table.score),
  ],
);

export const seoScores = pgTable(
  'seo_scores',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    titleScore: integer('title_score').notNull().default(0),
    descriptionScore: integer('description_score').notNull().default(0),
    schemaScore: integer('schema_score').notNull().default(0),
    imageScore: integer('image_score').notNull().default(0),
    linkScore: integer('link_score').notNull().default(0),
    contentScore: integer('content_score').notNull().default(0),
    overallScore: integer('overall_score').notNull().default(0),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    uniqueIndex('uq_seo_scores_entity').on(table.entityType, table.entityId),
  ],
);

export const seoFaqs = pgTable(
  'seo_faqs',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    question: varchar('question', { length: 500 }).notNull(),
    answer: text('answer').notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    isAiGenerated: boolean('is_ai_generated').notNull().default(false),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [
    index('idx_seo_faqs_entity').on(table.entityType, table.entityId),
  ],
);

export const seoKeywords = pgTable(
  'seo_keywords',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    keyword: varchar('keyword', { length: 255 }).notNull(),
    searchVolume: integer('search_volume'),
    difficulty: integer('difficulty'),
    isPrimary: boolean('is_primary').notNull().default(false),
    source: varchar('source', { length: 50 }).notNull().default('manual'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_seo_keywords_entity').on(table.entityType, table.entityId),
  ],
);

export const seoInternalLinks = pgTable(
  'seo_internal_links',
  {
    id: id(),
    sourceEntityType: varchar('source_entity_type', { length: 50 }).notNull(),
    sourceEntityId: uuid('source_entity_id').notNull(),
    targetEntityType: varchar('target_entity_type', { length: 50 }).notNull(),
    targetEntityId: uuid('target_entity_id').notNull(),
    anchorText: varchar('anchor_text', { length: 255 }),
    relevanceScore: integer('relevance_score').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_seo_links_source').on(table.sourceEntityType, table.sourceEntityId),
  ],
);

// ─── CMS Experience Platform (Phase 14) ─────────────────────────────────────

export const cmsTemplates = pgTable(
  'cms_templates',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    description: text('description'),
    pageType: varchar('page_type', { length: 50 }).notNull().default('custom'),
    blocks: jsonb('blocks').notNull().default([]),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_cms_templates_type').on(table.pageType, table.isActive)],
);

export const cmsMenus = pgTable(
  'cms_menus',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    location: varchar('location', { length: 50 }).notNull(),
    locale: varchar('locale', { length: 10 }).notNull().default('en'),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
    ...softDelete,
  },
  (table) => [index('idx_cms_menus_location').on(table.location, table.isActive)],
);

export const cmsMenuItems = pgTable(
  'cms_menu_items',
  {
    id: id(),
    menuId: uuid('menu_id')
      .notNull()
      .references(() => cmsMenus.id, { onDelete: 'cascade' }),
    parentId: uuid('parent_id'),
    label: varchar('label', { length: 255 }).notNull(),
    url: text('url'),
    pageId: uuid('page_id').references(() => pages.id, { onDelete: 'set null' }),
    openInNewTab: boolean('open_in_new_tab').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    ...timestamps,
  },
  (table) => [
    index('idx_cms_menu_items_menu').on(table.menuId, table.sortOrder),
    index('idx_cms_menu_items_parent').on(table.parentId),
  ],
);

export const cmsWidgets = pgTable(
  'cms_widgets',
  {
    id: id(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull().unique(),
    widgetType: varchar('widget_type', { length: 50 }).notNull(),
    config: jsonb('config').notNull().default({}),
    placement: varchar('placement', { length: 50 }).notNull().default('global'),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    startsAt: timestamp('starts_at', { withTimezone: true }),
    endsAt: timestamp('ends_at', { withTimezone: true }),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    index('idx_cms_widgets_active').on(table.isActive, table.placement),
    index('idx_cms_widgets_type').on(table.widgetType),
  ],
);

export const cmsPublishEvents = pgTable(
  'cms_publish_events',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    fromStatus: varchar('from_status', { length: 30 }),
    toStatus: varchar('to_status', { length: 30 }).notNull(),
    actorId: uuid('actor_id'),
    notes: text('notes'),
    ...timestamps,
  },
  (table) => [
    index('idx_cms_publish_events_entity').on(table.entityType, table.entityId),
  ],
);

/** Locale-specific page content rows (Phase 14.5) */
export const cmsPageTranslations = pgTable(
  'cms_page_translations',
  {
    id: id(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    locale: varchar('locale', { length: 10 }).notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    content: text('content').notNull().default(''),
    blocks: jsonb('blocks').notNull().default([]),
    excerpt: text('excerpt'),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    status: varchar('status', { length: 30 }).notNull().default('draft'),
    isPublished: boolean('is_published').notNull().default(false),
    publishedAt: timestamp('published_at', { withTimezone: true }),
    translationStatus: varchar('translation_status', { length: 30 }).notNull().default('draft'),
    sourceLocale: varchar('source_locale', { length: 10 }).notNull().default('en'),
    ...timestamps,
    ...softDelete,
  },
  (table) => [
    uniqueIndex('uq_cms_page_translations_page_locale').on(table.pageId, table.locale).where(sql`deleted_at IS NULL`),
    uniqueIndex('uq_cms_page_translations_slug_locale').on(table.slug, table.locale).where(sql`deleted_at IS NULL`),
    index('idx_cms_page_translations_locale').on(table.locale, table.isPublished),
  ],
);

/** Draft preview tokens (Phase 14.6) */
export const cmsPreviewTokens = pgTable(
  'cms_preview_tokens',
  {
    id: id(),
    token: varchar('token', { length: 64 }).notNull().unique(),
    pageId: uuid('page_id')
      .notNull()
      .references(() => pages.id, { onDelete: 'cascade' }),
    locale: varchar('locale', { length: 10 }).default('en'),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdBy: uuid('created_by'),
    maxViews: integer('max_views'),
    viewCount: integer('view_count').notNull().default(0),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_cms_preview_tokens_page').on(table.pageId),
    index('idx_cms_preview_tokens_expires').on(table.expiresAt),
  ],
);

/** Content analytics events (Phase 14.6) */
export const cmsContentEvents = pgTable(
  'cms_content_events',
  {
    id: id(),
    entityType: varchar('entity_type', { length: 50 }).notNull(),
    entityId: uuid('entity_id').notNull(),
    eventType: varchar('event_type', { length: 50 }).notNull(),
    locale: varchar('locale', { length: 10 }).default('en'),
    path: varchar('path', { length: 500 }),
    sessionId: varchar('session_id', { length: 100 }),
    userId: uuid('user_id'),
    meta: jsonb('meta').default({}),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index('idx_cms_content_events_entity').on(table.entityType, table.entityId, table.createdAt),
    index('idx_cms_content_events_type').on(table.eventType, table.createdAt),
  ],
);
