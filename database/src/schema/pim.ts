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
import { sql } from 'drizzle-orm';
import { id, timestamps, softDelete, auditColumns } from './_shared';
import { products, productVariants, categories, brands, attributes } from './catalog';
import { mediaAssets } from './media';

/**
 * Enterprise PIM — Phase 0.
 * Additive only. Existing catalog tables stay the live read path until cutover.
 */

// ─────────────────────────────────────────────────────────────────────────────
// Catalog structure: types, families, groups, sets, templates
// ─────────────────────────────────────────────────────────────────────────────

export const productTypes = pgTable(
  'product_types',
  {
    id: id(),
    code: varchar('code', { length: 60 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    description: text('description'),
    icon: varchar('icon', { length: 60 }),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex('uq_product_types_code').on(t.code).where(sql`deleted_at IS NULL`),
    index('idx_product_types_active').on(t.isActive),
  ],
);

// Product family groups sibling colorways/series (e.g. Hot Wheels Monster Trucks)
export const productFamilies = pgTable(
  'product_families',
  {
    id: id(),
    name: varchar('name', { length: 160 }).notNull(),
    slug: varchar('slug', { length: 255 }).notNull(),
    brandId: uuid('brand_id').references(() => brands.id),
    productTypeId: uuid('product_type_id').references(() => productTypes.id),
    description: text('description'),
    imageUrl: text('image_url'),
    isActive: boolean('is_active').notNull().default(true),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex('uq_product_families_slug').on(t.slug).where(sql`deleted_at IS NULL`),
    index('idx_product_families_brand').on(t.brandId),
    index('idx_product_families_type').on(t.productTypeId),
  ],
);

export const attributeGroups = pgTable(
  'attribute_groups',
  {
    id: id(),
    code: varchar('code', { length: 60 }).notNull(),
    name: varchar('name', { length: 120 }).notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex('uq_attribute_groups_code').on(t.code)],
);

export const attributeSets = pgTable(
  'attribute_sets',
  {
    id: id(),
    code: varchar('code', { length: 80 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    productTypeId: uuid('product_type_id').references(() => productTypes.id),
    isActive: boolean('is_active').notNull().default(true),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex('uq_attribute_sets_code').on(t.code).where(sql`deleted_at IS NULL`),
    index('idx_attribute_sets_type').on(t.productTypeId),
  ],
);

// A set may be further scoped to specific brands (LEGO vs Hot Wheels vs Mattel)
export const attributeSetBrands = pgTable(
  'attribute_set_brands',
  {
    id: id(),
    attributeSetId: uuid('attribute_set_id')
      .notNull()
      .references(() => attributeSets.id, { onDelete: 'cascade' }),
    brandId: uuid('brand_id')
      .notNull()
      .references(() => brands.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('uq_attribute_set_brand').on(t.attributeSetId, t.brandId),
    index('idx_attribute_set_brands_brand').on(t.brandId),
  ],
);

// Set membership: which attributes appear, in which group, required, order, validation
export const attributeSetAttributes = pgTable(
  'attribute_set_attributes',
  {
    id: id(),
    attributeSetId: uuid('attribute_set_id')
      .notNull()
      .references(() => attributeSets.id, { onDelete: 'cascade' }),
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attributes.id, { onDelete: 'cascade' }),
    groupId: uuid('group_id').references(() => attributeGroups.id, { onDelete: 'set null' }),
    required: boolean('required').notNull().default(false),
    unit: varchar('unit', { length: 30 }),
    dataType: varchar('data_type', { length: 20 }).notNull().default('text'), // text|number|boolean|select|multiselect|json
    validation: jsonb('validation').notNull().default({}).$type<Record<string, unknown>>(),
    filterable: boolean('filterable').notNull().default(true),
    variantAxis: boolean('variant_axis').notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('uq_set_attribute').on(t.attributeSetId, t.attributeId),
    index('idx_set_attributes_set').on(t.attributeSetId, t.sortOrder),
  ],
);

// One-click starter: template -> type + set + defaults + content seeds
export const productTemplates = pgTable(
  'product_templates',
  {
    id: id(),
    code: varchar('code', { length: 80 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    productTypeId: uuid('product_type_id').references(() => productTypes.id),
    brandId: uuid('brand_id').references(() => brands.id),
    attributeSetId: uuid('attribute_set_id').references(() => attributeSets.id),
    defaults: jsonb('defaults').notNull().default({}).$type<Record<string, unknown>>(), // gstRate, hsnCode, flags, age…
    contentSeeds: jsonb('content_seeds').notNull().default({}).$type<Record<string, unknown>>(), // pre-created content sections
    icon: varchar('icon', { length: 60 }),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: boolean('is_active').notNull().default(true),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex('uq_product_templates_code').on(t.code).where(sql`deleted_at IS NULL`),
    index('idx_product_templates_type').on(t.productTypeId),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Typed EAV (replaces freeform product_attributes over time)
// ─────────────────────────────────────────────────────────────────────────────

export const productAttributeValues = pgTable(
  'product_attribute_values',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    attributeId: uuid('attribute_id')
      .notNull()
      .references(() => attributes.id, { onDelete: 'cascade' }),
    locale: varchar('locale', { length: 10 }).notNull().default('en'),
    valueText: text('value_text'),
    valueNumber: varchar('value_number', { length: 60 }),
    valueBoolean: boolean('value_boolean'),
    valueJson: jsonb('value_json').$type<unknown>(),
    ...timestamps,
  },
  (t) => [
    uniqueIndex('uq_product_attribute_typed').on(t.productId, t.attributeId, t.locale),
    index('idx_pav_product').on(t.productId),
    index('idx_pav_attribute').on(t.attributeId),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Structured product content (queryable, AI-fillable) — supersedes pdp_content blob
// ─────────────────────────────────────────────────────────────────────────────

export const productContent = pgTable(
  'product_content',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    section: varchar('section', { length: 60 }).notNull(), // key_features | learning_benefits | why_parents_love | care | safety | whats_included | warranty | return_info | gift_suitable | faqs | summary
    items: jsonb('items').notNull().default([]).$type<unknown>(),
    locale: varchar('locale', { length: 10 }).notNull().default('en'),
    sortOrder: integer('sort_order').notNull().default(0),
    generatedByAi: boolean('generated_by_ai').notNull().default(false),
    ...auditColumns,
    ...timestamps,
  },
  (t) => [
    uniqueIndex('uq_product_content_section').on(t.productId, t.section, t.locale),
    index('idx_product_content_product').on(t.productId),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Compliance (India toy requirements)
// ─────────────────────────────────────────────────────────────────────────────

export const productCompliance = pgTable(
  'product_compliance',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    countryOfOrigin: varchar('country_of_origin', { length: 2 }).notNull().default('IN'),
    manufacturer: varchar('manufacturer', { length: 255 }),
    importer: varchar('importer', { length: 255 }),
    packer: varchar('packer', { length: 255 }),
    customerCare: varchar('customer_care', { length: 255 }),
    bisNumber: varchar('bis_number', { length: 120 }),
    licenseNumber: varchar('license_number', { length: 120 }),
    safetyWarning: text('safety_warning'),
    warranty: text('warranty'),
    returnPolicy: text('return_policy'),
    extra: jsonb('extra').notNull().default({}).$type<Record<string, unknown>>(),
    ...auditColumns,
    ...timestamps,
  },
  (t) => [uniqueIndex('uq_product_compliance_product').on(t.productId)],
);

// ─────────────────────────────────────────────────────────────────────────────
// Enterprise product media — DAM-linked, role-based
// ─────────────────────────────────────────────────────────────────────────────

export const productMedia = pgTable(
  'product_media',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    assetId: uuid('asset_id')
      .notNull()
      .references(() => mediaAssets.id, { onDelete: 'cascade' }),
    role: varchar('role', { length: 40 }).notNull().default('gallery'), // thumbnail|gallery|lifestyle|hover|manual_pdf|certificate|packaging|video|360
    variantId: uuid('variant_id').references(() => productVariants.id, { onDelete: 'set null' }),
    sortOrder: integer('sort_order').notNull().default(0),
    ...timestamps,
  },
  (t) => [
    // variantId is part of the identity of a media row: one asset can be a
    // product-level gallery image AND be assigned to several variants, which
    // is exactly one row each. Without variantId in the key, assigning an
    // already-uploaded image to a colour collided with its product-level row
    // and the whole media save was rejected. NULLS NOT DISTINCT keeps the
    // product-level row (variant_id IS NULL) unique too.
    // NOTE: the live index (migration 0069) is declared NULLS NOT DISTINCT so
    // that two product-level rows (variant_id IS NULL) for the same asset+role
    // still collide. drizzle-orm 0.45's uniqueIndex builder cannot express
    // that, so the column list below is the closest equivalent — treat
    // migration 0069 as authoritative and do not regenerate this index.
    uniqueIndex('uq_product_media_role').on(t.productId, t.assetId, t.role, t.variantId),
    index('idx_product_media_product').on(t.productId, t.sortOrder),
    index('idx_product_media_asset').on(t.assetId),
    index('idx_product_media_variant').on(t.variantId),
  ],
);

// ─────────────────────────────────────────────────────────────────────────────
// Unified product SEO ops (employee edits 3 fields; rest generated)
// ─────────────────────────────────────────────────────────────────────────────

export const productSeo = pgTable(
  'product_seo',
  {
    productId: uuid('product_id')
      .primaryKey()
      .references(() => products.id, { onDelete: 'cascade' }),
    metaTitle: varchar('meta_title', { length: 255 }),
    metaDescription: text('meta_description'),
    focusKeyword: varchar('focus_keyword', { length: 160 }),
    canonicalUrl: text('canonical_url'),
    ogTitle: varchar('og_title', { length: 255 }),
    ogDescription: text('og_description'),
    ogImageUrl: text('og_image_url'),
    twitterCard: varchar('twitter_card', { length: 40 }).default('summary_large_image'),
    robots: varchar('robots', { length: 120 }).default('index,follow'),
    schemaOverride: jsonb('schema_override').$type<Record<string, unknown>>(),
    seoScore: integer('seo_score'),
    generatedByAi: boolean('generated_by_ai').notNull().default(false),
    approvedBy: uuid('approved_by'),
    generatedAt: timestamp('generated_at', { withTimezone: true }),
    locale: varchar('locale', { length: 10 }).notNull().default('en'),
    ...auditColumns,
    ...timestamps,
  },
  (t) => [index('idx_product_seo_focus').on(t.focusKeyword)],
);

// ─────────────────────────────────────────────────────────────────────────────
// Gifting + search metadata + intelligence
// ─────────────────────────────────────────────────────────────────────────────

export const productGifting = pgTable(
  'product_gifting',
  {
    productId: uuid('product_id')
      .primaryKey()
      .references(() => products.id, { onDelete: 'cascade' }),
    occasions: jsonb('occasions').notNull().default([]).$type<string[]>(), // birthday, christmas, rakhi…
    ageGift: boolean('age_gift').notNull().default(false),
    genderNeutral: boolean('gender_neutral').notNull().default(true),
    giftWrap: boolean('gift_wrap').notNull().default(false),
    giftMessage: boolean('gift_message').notNull().default(false),
    giftNote: text('gift_note'),
    ...timestamps,
  },
);

export const productSearchMeta = pgTable(
  'product_search_meta',
  {
    productId: uuid('product_id')
      .primaryKey()
      .references(() => products.id, { onDelete: 'cascade' }),
    synonyms: jsonb('synonyms').notNull().default([]).$type<string[]>(),
    keywords: jsonb('keywords').notNull().default([]).$type<string[]>(),
    hiddenKeywords: jsonb('hidden_keywords').notNull().default([]).$type<string[]>(),
    boost: integer('boost').notNull().default(0),
    ...timestamps,
  },
);

// Product Intelligence — multi-dimensional health, computed
export const productIntelligence = pgTable(
  'product_intelligence',
  {
    productId: uuid('product_id')
      .primaryKey()
      .references(() => products.id, { onDelete: 'cascade' }),
    overallScore: integer('overall_score'),
    generalScore: integer('general_score'),
    mediaScore: integer('media_score'),
    contentScore: integer('content_score'),
    seoScore: integer('seo_score'),
    complianceScore: integer('compliance_score'),
    specsScore: integer('specs_score'),
    searchScore: integer('search_score'),
    qualityScore: integer('quality_score'),
    conversionScore: integer('conversion_score'),
    breakdown: jsonb('breakdown').notNull().default({}).$type<Record<string, unknown>>(),
    computedAt: timestamp('computed_at', { withTimezone: true }),
    ...timestamps,
  },
  (t) => [index('idx_product_intelligence_overall').on(t.overallScore)],
);

// Formalized activity timeline (extends existing activity with typed events)
export const productActivity = pgTable(
  'product_activity',
  {
    id: id(),
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'cascade' }),
    event: varchar('event', { length: 60 }).notNull(), // created|edited|submitted|approved|published|price_changed|stock_updated|archived|ai_generated…
    payload: jsonb('payload').notNull().default({}).$type<Record<string, unknown>>(),
    actor: uuid('actor'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_product_activity_product').on(t.productId, t.createdAt),
    index('idx_product_activity_event').on(t.event),
  ],
);

// Link products into the PIM structure (additive columns handled in migration)
export const pimProductExtensions = pgTable(
  'pim_product_extensions',
  {
    productId: uuid('product_id')
      .primaryKey()
      .references(() => products.id, { onDelete: 'cascade' }),
    productTypeId: uuid('product_type_id').references(() => productTypes.id, { onDelete: 'set null' }),
    attributeSetId: uuid('attribute_set_id').references(() => attributeSets.id, { onDelete: 'set null' }),
    familyId: uuid('family_id').references(() => productFamilies.id, { onDelete: 'set null' }),
    shortName: varchar('short_name', { length: 160 }),
    launchAt: timestamp('launch_at', { withTimezone: true }),
    discontinueAt: timestamp('discontinue_at', { withTimezone: true }),
    isTrending: boolean('is_trending').notNull().default(false),
    isNewArrival: boolean('is_new_arrival').notNull().default(false),
    isBestSeller: boolean('is_best_seller').notNull().default(false),
    isRecommended: boolean('is_recommended').notNull().default(false),
    visibility: varchar('visibility', { length: 30 }).notNull().default('catalog_search'), // catalog_search|catalog|search|hidden
    ...timestamps,
  },
  (t) => [
    index('idx_pim_ext_type').on(t.productTypeId),
    index('idx_pim_ext_family').on(t.familyId),
    index('idx_pim_ext_flags').on(t.isTrending, t.isNewArrival, t.isBestSeller),
  ],
);

// Optional: tie categories to a default product type (drives dynamic form)
export const categoryProductTypes = pgTable(
  'category_product_types',
  {
    categoryId: uuid('category_id')
      .primaryKey()
      .references(() => categories.id, { onDelete: 'cascade' }),
    productTypeId: uuid('product_type_id')
      .notNull()
      .references(() => productTypes.id, { onDelete: 'cascade' }),
    ...timestamps,
  },
);

/**
 * Catalog Rules — configuration that drives required fields / validations.
 * Scope: category | product_type | brand | global
 * Example: Ride On → battery_required, max_load, motor_power, charging_time, BIS.
 * No UI hardcoding — DynamicForm + Validation read these rules.
 */
export const catalogRules = pgTable(
  'catalog_rules',
  {
    id: id(),
    code: varchar('code', { length: 80 }).notNull(),
    name: varchar('name', { length: 160 }).notNull(),
    description: text('description'),
    scope: varchar('scope', { length: 30 }).notNull().default('product_type'), // global|category|product_type|brand
    categoryId: uuid('category_id').references(() => categories.id, { onDelete: 'cascade' }),
    productTypeId: uuid('product_type_id').references(() => productTypes.id, { onDelete: 'cascade' }),
    brandId: uuid('brand_id').references(() => brands.id, { onDelete: 'cascade' }),
    /** Declarative requirements */
    requiredAttributes: jsonb('required_attributes').notNull().default([]).$type<string[]>(), // attribute codes
    requiredContentSections: jsonb('required_content_sections').notNull().default([]).$type<string[]>(),
    requiredComplianceFields: jsonb('required_compliance_fields').notNull().default([]).$type<string[]>(),
    requiredMediaRoles: jsonb('required_media_roles').notNull().default([]).$type<string[]>(),
    defaultTemplateId: uuid('default_template_id').references(() => productTemplates.id, { onDelete: 'set null' }),
    minSeoScore: integer('min_seo_score'),
    minOverallScore: integer('min_overall_score'),
    isActive: boolean('is_active').notNull().default(true),
    priority: integer('priority').notNull().default(100),
    ...auditColumns,
    ...timestamps,
    ...softDelete,
  },
  (t) => [
    uniqueIndex('uq_catalog_rules_code').on(t.code).where(sql`deleted_at IS NULL`),
    index('idx_catalog_rules_scope').on(t.scope, t.isActive),
    index('idx_catalog_rules_type').on(t.productTypeId),
    index('idx_catalog_rules_category').on(t.categoryId),
    index('idx_catalog_rules_brand').on(t.brandId),
  ],
);

/**
 * Brand PIM defaults — brands define collections defaults, attribute sets,
 * templates, SEO defaults, and trust badges (not hardcoded).
 */
export const brandPimDefaults = pgTable(
  'brand_pim_defaults',
  {
    brandId: uuid('brand_id')
      .primaryKey()
      .references(() => brands.id, { onDelete: 'cascade' }),
    defaultProductTypeId: uuid('default_product_type_id').references(() => productTypes.id, { onDelete: 'set null' }),
    defaultAttributeSetId: uuid('default_attribute_set_id').references(() => attributeSets.id, { onDelete: 'set null' }),
    defaultTemplateId: uuid('default_template_id').references(() => productTemplates.id, { onDelete: 'set null' }),
    seoTitleTemplate: varchar('seo_title_template', { length: 255 }),
    seoDescriptionTemplate: text('seo_description_template'),
    trustBadges: jsonb('trust_badges').notNull().default([]).$type<string[]>(),
    defaultGstRate: varchar('default_gst_rate', { length: 10 }),
    defaultHsnCode: varchar('default_hsn_code', { length: 20 }),
    extra: jsonb('extra').notNull().default({}).$type<Record<string, unknown>>(),
    ...auditColumns,
    ...timestamps,
  },
);

