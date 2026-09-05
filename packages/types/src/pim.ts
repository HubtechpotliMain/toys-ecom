import type { ImageVariantMap } from './media-variants';
/**
 * Enterprise PIM contracts (shared API/admin).
 * Category → ProductType → (Brand?) → AttributeSet(s) → Groups → Attributes → Dynamic Form
 */

export type PimDataType = 'text' | 'number' | 'boolean' | 'select' | 'multiselect' | 'json';

export interface ProductType {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  icon?: string | null;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductFamily {
  id: string;
  name: string;
  slug: string;
  brandId?: string | null;
  productTypeId?: string | null;
  description?: string | null;
  imageUrl?: string | null;
  isActive: boolean;
}

export interface AttributeGroup {
  id: string;
  code: string;
  name: string;
  sortOrder: number;
}

export interface AttributeDefinitionLite {
  id: string;
  name: string;
  type: string;
}

export interface AttributeSetAttribute {
  id: string;
  attributeSetId: string;
  attributeId: string;
  groupId?: string | null;
  required: boolean;
  unit?: string | null;
  dataType: PimDataType;
  validation: Record<string, unknown>;
  filterable: boolean;
  variantAxis: boolean;
  sortOrder: number;
  /** joined */
  attribute?: AttributeDefinitionLite;
  options?: string[];
}

export interface AttributeSet {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  productTypeId?: string | null;
  isActive: boolean;
  attributes?: AttributeSetAttribute[];
  brandIds?: string[];
}

export interface ProductTemplate {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  productTypeId?: string | null;
  brandId?: string | null;
  attributeSetId?: string | null;
  defaults: Record<string, unknown>;
  contentSeeds: Record<string, unknown>;
  icon?: string | null;
  sortOrder: number;
  isActive: boolean;
}

/** Resolved dynamic form for a (category?, productType, brand?) */
export interface DynamicFormField {
  attributeId: string;
  code: string;
  label: string;
  dataType: PimDataType;
  group: string;
  required: boolean;
  unit?: string | null;
  options: string[];
  variantAxis: boolean;
  sortOrder: number;
  value?: unknown;
}

export interface DynamicFormGroup {
  code: string;
  name: string;
  sortOrder: number;
  fields: DynamicFormField[];
}

export interface DynamicFormSchema {
  productTypeId: string | null;
  attributeSetIds: string[];
  groups: DynamicFormGroup[];
}

// Typed EAV value
export interface ProductAttributeValue {
  attributeId: string;
  locale: string;
  valueText?: string | null;
  valueNumber?: string | null;
  valueBoolean?: boolean | null;
  valueJson?: unknown;
}

// Structured content sections
export type ProductContentSection =
  | 'summary'
  | 'key_features'
  | 'learning_benefits'
  | 'why_parents_love'
  | 'care'
  | 'safety'
  | 'whats_included'
  | 'warranty'
  | 'return_info'
  | 'gift_suitable'
  | 'faqs';

export interface ProductContent {
  id: string;
  productId: string;
  section: ProductContentSection | string;
  items: unknown;
  locale: string;
  sortOrder: number;
  generatedByAi: boolean;
}

export interface ProductCompliance {
  productId: string;
  countryOfOrigin: string;
  manufacturer?: string | null;
  importer?: string | null;
  packer?: string | null;
  customerCare?: string | null;
  bisNumber?: string | null;
  licenseNumber?: string | null;
  safetyWarning?: string | null;
  warranty?: string | null;
  returnPolicy?: string | null;
  extra: Record<string, unknown>;
}

export type ProductMediaRole =
  | 'thumbnail'
  | 'primary'
  | 'gallery'
  | 'lifestyle'
  | 'hover'
  | 'manual_pdf'
  | 'certificate'
  | 'packaging'
  | 'video'
  | '360';

export interface ProductMedia {
  id: string;
  productId: string;
  assetId: string;
  role: ProductMediaRole | string;
  variantId?: string | null;
  sortOrder: number;
  url?: string;
  /** Image alt text — from product_images.alt or DAM asset altText */
  alt?: string | null;
  /**
   * DAM renditions (see ImageVariantMap). Absent/empty for legacy images;
   * clients pick the smallest rendition wider than the rendered box and fall
   * back to `url`.
   */
  variants?: ImageVariantMap;
  width?: number | null;
  height?: number | null;
  blurHash?: string | null;
}

export interface ProductSeo {
  productId: string;
  metaTitle?: string | null;
  metaDescription?: string | null;
  focusKeyword?: string | null;
  canonicalUrl?: string | null;
  ogTitle?: string | null;
  ogDescription?: string | null;
  ogImageUrl?: string | null;
  twitterCard?: string | null;
  robots?: string | null;
  schemaOverride?: Record<string, unknown> | null;
  seoScore?: number | null;
  generatedByAi: boolean;
  approvedBy?: string | null;
  generatedAt?: string | null;
  locale: string;
}

export interface ProductGifting {
  productId: string;
  occasions: string[];
  ageGift: boolean;
  genderNeutral: boolean;
  giftWrap: boolean;
  giftMessage: boolean;
  giftNote?: string | null;
}

export interface ProductSearchMeta {
  productId: string;
  synonyms: string[];
  keywords: string[];
  hiddenKeywords: string[];
  boost: number;
}

export interface ProductIntelligence {
  productId: string;
  overallScore?: number | null;
  generalScore?: number | null;
  mediaScore?: number | null;
  contentScore?: number | null;
  seoScore?: number | null;
  complianceScore?: number | null;
  specsScore?: number | null;
  searchScore?: number | null;
  qualityScore?: number | null;
  conversionScore?: number | null;
  breakdown: Record<string, unknown>;
  computedAt?: string | null;
}

export interface PimProductExtension {
  productId: string;
  productTypeId?: string | null;
  attributeSetId?: string | null;
  familyId?: string | null;
  shortName?: string | null;
  launchAt?: string | null;
  discontinueAt?: string | null;
  isTrending: boolean;
  isNewArrival: boolean;
  isBestSeller: boolean;
  isRecommended: boolean;
  visibility: string;
}

export type CatalogRuleScope = 'global' | 'category' | 'product_type' | 'brand';

export interface CatalogRule {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  scope: CatalogRuleScope | string;
  categoryId?: string | null;
  productTypeId?: string | null;
  brandId?: string | null;
  requiredAttributes: string[];
  requiredContentSections: string[];
  requiredComplianceFields: string[];
  requiredMediaRoles: string[];
  defaultTemplateId?: string | null;
  minSeoScore?: number | null;
  minOverallScore?: number | null;
  isActive: boolean;
  priority: number;
}

/** Merged rules for a product context (highest priority wins per field, union of required*) */
export interface ResolvedCatalogRules {
  requiredAttributes: string[];
  requiredContentSections: string[];
  requiredComplianceFields: string[];
  requiredMediaRoles: string[];
  defaultTemplateId?: string | null;
  minSeoScore?: number | null;
  minOverallScore?: number | null;
  appliedRuleCodes: string[];
}

export interface BrandPimDefaults {
  brandId: string;
  defaultProductTypeId?: string | null;
  defaultAttributeSetId?: string | null;
  defaultTemplateId?: string | null;
  seoTitleTemplate?: string | null;
  seoDescriptionTemplate?: string | null;
  trustBadges: string[];
  defaultGstRate?: string | null;
  defaultHsnCode?: string | null;
  extra: Record<string, unknown>;
}

