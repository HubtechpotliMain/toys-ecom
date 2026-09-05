import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  ValidateNested,
  MaxLength,
  Min,
} from 'class-validator';

/** Whitelisted write DTOs — never spread raw body into Drizzle. */

export class UpsertExtensionDto {
  @IsOptional() @IsUUID() productTypeId?: string | null;
  @IsOptional() @IsUUID() attributeSetId?: string | null;
  @IsOptional() @IsUUID() familyId?: string | null;
  @IsOptional() @IsString() @MaxLength(160) shortName?: string | null;
  @IsOptional() @IsString() launchAt?: string | null;
  @IsOptional() @IsString() discontinueAt?: string | null;
  @IsOptional() @IsBoolean() isTrending?: boolean;
  @IsOptional() @IsBoolean() isNewArrival?: boolean;
  @IsOptional() @IsBoolean() isBestSeller?: boolean;
  @IsOptional() @IsBoolean() isRecommended?: boolean;
  @IsOptional() @IsString() @MaxLength(30) visibility?: string;
}

export class UpsertContentDto {
  @IsString() @MaxLength(60) section!: string;
  @IsOptional() items?: unknown;
  @IsOptional() @IsBoolean() generatedByAi?: boolean;
  @IsOptional() @IsString() @MaxLength(10) locale?: string;
}

export class UpsertComplianceDto {
  @IsOptional() @IsString() @MaxLength(2) countryOfOrigin?: string;
  @IsOptional() @IsString() @MaxLength(255) manufacturer?: string | null;
  @IsOptional() @IsString() @MaxLength(255) importer?: string | null;
  @IsOptional() @IsString() @MaxLength(255) packer?: string | null;
  @IsOptional() @IsString() @MaxLength(255) customerCare?: string | null;
  @IsOptional() @IsString() @MaxLength(120) bisNumber?: string | null;
  @IsOptional() @IsString() @MaxLength(120) licenseNumber?: string | null;
  @IsOptional() @IsString() safetyWarning?: string | null;
  @IsOptional() @IsString() warranty?: string | null;
  @IsOptional() @IsString() returnPolicy?: string | null;
  @IsOptional() @IsObject() extra?: Record<string, unknown>;
}

/**
 * Collapses any robots directive to `index,follow`. Exported so the AI SEO
 * service and anything else writing this column can reuse the exact rule.
 */
export function normalizeRobots(value: unknown): string | null {
  if (value == null || value === '') return null;
  if (typeof value !== 'string') return null;
  return /noindex|nofollow|none/i.test(value) ? 'index,follow' : value;
}

/**
 * SEO limits are the storefront's rendering limits (apps/web/lib/seo-engine.ts
 * MAX_TITLE_LENGTH / MAX_DESCRIPTION_LENGTH) and the wizard's counters. The
 * DTO used to allow 255/unbounded, so a 90-character title saved "fine" and
 * was then silently cut at 60 on the live page.
 */
export const SEO_META_TITLE_MAX = 60;
export const SEO_META_DESCRIPTION_MAX = 160;
export const SEO_TWITTER_CARDS = ['summary', 'summary_large_image'] as const;
export const SEO_ROBOTS_VALUES = ['index,follow', 'index', 'follow', 'all'] as const;

/** Blank strings from the wizard mean "unset" — store NULL, never ''. */
const emptyToNull = ({ value }: { value: unknown }) =>
  typeof value === 'string' && value.trim() === '' ? null : typeof value === 'string' ? value.trim() : value;

/** Absolute http(s) URL, or a site-relative path such as `/products/my-slug`. */
export const CANONICAL_URL_RE = /^(\/(?!\/)[^\s]*|https?:\/\/[^\s]+)$/i;

export class UpsertSeoDto {
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(SEO_META_TITLE_MAX, { message: `Meta title must be ${SEO_META_TITLE_MAX} characters or fewer` })
  metaTitle?: string | null;
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(SEO_META_DESCRIPTION_MAX, { message: `Meta description must be ${SEO_META_DESCRIPTION_MAX} characters or fewer` })
  metaDescription?: string | null;
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(160, { message: 'Focus keyword must be 160 characters or fewer' })
  focusKeyword?: string | null;
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(2048)
  @Matches(CANONICAL_URL_RE, { message: 'Canonical URL must be an http(s) URL or a path starting with /' })
  canonicalUrl?: string | null;
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(255, { message: 'OG title must be 255 characters or fewer' })
  ogTitle?: string | null;
  @IsOptional()
  @Transform(emptyToNull)
  @IsString()
  @MaxLength(500, { message: 'OG description must be 500 characters or fewer' })
  ogDescription?: string | null;
  @IsOptional() @Transform(emptyToNull) @IsString() @MaxLength(2048) ogImageUrl?: string | null;
  @IsOptional()
  @Transform(emptyToNull)
  @IsIn(SEO_TWITTER_CARDS, { message: 'Twitter card must be summary or summary_large_image' })
  twitterCard?: string | null;
  /**
   * Normalised on write: any `noindex` / `nofollow` token is stripped and the
   * value collapses to `index,follow`; whitespace and case are folded so only
   * the values in SEO_ROBOTS_VALUES can be stored.
   *
   * A single product saved with `noindex` — by hand, or by the AI SEO
   * generator hallucinating one — silently disappears from search with
   * nothing in the storefront to show for it, and nobody notices for weeks.
   * The storefront ignores this field entirely (see productMeta() in
   * apps/web/lib/seo-engine.ts); sanitising it here means the stored data
   * cannot disagree with what is actually served either.
   */
  @IsOptional()
  @Transform(({ value }) => {
    const v = normalizeRobots(value);
    return typeof v === 'string' ? v.toLowerCase().replace(/\s+/g, '') : v;
  })
  @IsIn(SEO_ROBOTS_VALUES, { message: 'Robots must be one of: index,follow · index · follow · all' })
  robots?: string | null;
  @IsOptional() @IsBoolean() generatedByAi?: boolean;
}

export class UpsertGiftingDto {
  @IsOptional() @IsArray() occasions?: string[];
  @IsOptional() @IsBoolean() ageGift?: boolean;
  @IsOptional() @IsBoolean() genderNeutral?: boolean;
  @IsOptional() @IsBoolean() giftWrap?: boolean;
  @IsOptional() @IsBoolean() giftMessage?: boolean;
  @IsOptional() @IsString() giftNote?: string | null;
}

export const SEARCH_KEYWORD_MAX_LENGTH = 100;
export const SEARCH_KEYWORD_MAX_ITEMS = 200;
export const SEARCH_KEYWORDS_INVALID_MESSAGE = 'Search keywords must contain valid text values.';

const keywordListRules = () =>
  [
    IsArray({ message: SEARCH_KEYWORDS_INVALID_MESSAGE }),
    ArrayMaxSize(SEARCH_KEYWORD_MAX_ITEMS, { message: `At most ${SEARCH_KEYWORD_MAX_ITEMS} search keywords are allowed` }),
    IsString({ each: true, message: SEARCH_KEYWORDS_INVALID_MESSAGE }),
    MaxLength(SEARCH_KEYWORD_MAX_LENGTH, { each: true, message: `Each search keyword must be ${SEARCH_KEYWORD_MAX_LENGTH} characters or fewer` }),
  ] as const;

function KeywordList(): PropertyDecorator {
  const rules = keywordListRules();
  return (target, key) => {
    IsOptional()(target, key);
    for (const rule of rules) rule(target, key);
  };
}

/**
 * Trim, drop blanks and case-insensitive repeats (first spelling wins), keep
 * order. Unicode (Hindi, emoji) passes through untouched; only whitespace is
 * normalised. Applied after DTO validation, so every entry is a string here.
 */
export function normalizeKeywordList(values: readonly string[] | undefined): string[] | undefined {
  if (values === undefined) return undefined;
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of values) {
    const v = raw.replace(/\s+/g, ' ').trim();
    if (!v) continue;
    const key = v.toLocaleLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(v);
  }
  return out;
}

export class UpsertSearchMetaDto {
  @KeywordList() synonyms?: string[];
  @KeywordList() keywords?: string[];
  @KeywordList() hiddenKeywords?: string[];
  @IsOptional() @IsInt() @Min(-100) @Max(100) boost?: number;
}

export class SpecRowDto {
  @IsString() @MaxLength(100) key!: string;
  @IsString() value!: string;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
  @IsOptional() @IsString() @MaxLength(100) group?: string | null;
}

export class ReplaceSpecificationsDto {
  @IsArray() rows!: SpecRowDto[];
}

export class MediaItemDto {
  @IsUUID() assetId!: string;
  @IsString() @MaxLength(40) role!: string;
  @IsOptional() @IsUUID() variantId?: string | null;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class ReplaceMediaDto {
  // @IsArray() alone never validated the elements — every field of every item
  // reached Drizzle unchecked. ValidateNested + Type are what make MediaItemDto
  // actually run.
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => MediaItemDto)
  items!: MediaItemDto[];
}

export class SaveAttributeValueDto {
  @IsUUID() attributeId!: string;
  @IsOptional() @IsString() @MaxLength(10) locale?: string;
  @IsOptional() @IsString() valueText?: string | null;
  @IsOptional() @IsString() valueNumber?: string | null;
  @IsOptional() @IsBoolean() valueBoolean?: boolean | null;
  @IsOptional() valueJson?: unknown;
}

export class CreateAttributeDto {
  @IsString() @MaxLength(80) code!: string;
  @IsString() @MaxLength(100) name!: string;
  @IsOptional() @IsString() @MaxLength(20) type?: string;
  @IsOptional() @IsArray() options?: string[];
}

export class UpdateAttributeDto {
  @IsOptional() @IsString() @MaxLength(80) code?: string;
  @IsOptional() @IsString() @MaxLength(100) name?: string;
  @IsOptional() @IsString() @MaxLength(20) type?: string;
}

export class CreateProductTypeDto {
  @IsString() @MaxLength(60) code!: string;
  @IsString() @MaxLength(120) name!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() @MaxLength(60) icon?: string;
  @IsOptional() @IsInt() @Min(0) sortOrder?: number;
}

export class UpdateProductTypeDto {
  @IsOptional() @IsString() @MaxLength(60) code?: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsString() description?: string | null;
  @IsOptional() @IsString() @MaxLength(60) icon?: string | null;
  @IsOptional() @IsInt() sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateAttributeGroupDto {
  @IsString() @MaxLength(60) code!: string;
  @IsString() @MaxLength(120) name!: string;
  @IsOptional() @IsInt() sortOrder?: number;
}

export class UpdateAttributeGroupDto {
  @IsOptional() @IsString() @MaxLength(60) code?: string;
  @IsOptional() @IsString() @MaxLength(120) name?: string;
  @IsOptional() @IsInt() sortOrder?: number;
}

export class CreateAttributeSetDto {
  @IsString() @MaxLength(80) code!: string;
  @IsString() @MaxLength(160) name!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsUUID() productTypeId?: string;
}

export class UpdateAttributeSetDto {
  @IsOptional() @IsString() @MaxLength(80) code?: string;
  @IsOptional() @IsString() @MaxLength(160) name?: string;
  @IsOptional() @IsString() description?: string | null;
  @IsOptional() @IsUUID() productTypeId?: string | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class AddSetAttributeDto {
  @IsUUID() attributeId!: string;
  @IsOptional() @IsUUID() groupId?: string;
  @IsOptional() @IsBoolean() required?: boolean;
  @IsOptional() @IsString() @MaxLength(20) dataType?: string;
  @IsOptional() @IsBoolean() variantAxis?: boolean;
  @IsOptional() @IsInt() sortOrder?: number;
}

export class SetBrandScopesDto {
  @IsArray() brandIds!: string[];
}

export class CreateTemplateDto {
  @IsString() @MaxLength(80) code!: string;
  @IsString() @MaxLength(160) name!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsUUID() productTypeId?: string;
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @IsUUID() attributeSetId?: string;
  @IsOptional() @IsObject() defaults?: Record<string, unknown>;
  @IsOptional() @IsObject() contentSeeds?: Record<string, unknown>;
  @IsOptional() @IsString() @MaxLength(60) icon?: string;
  @IsOptional() @IsInt() sortOrder?: number;
}

export class UpdateTemplateDto {
  @IsOptional() @IsString() @MaxLength(80) code?: string;
  @IsOptional() @IsString() @MaxLength(160) name?: string;
  @IsOptional() @IsString() description?: string | null;
  @IsOptional() @IsUUID() productTypeId?: string | null;
  @IsOptional() @IsUUID() brandId?: string | null;
  @IsOptional() @IsUUID() attributeSetId?: string | null;
  @IsOptional() @IsObject() defaults?: Record<string, unknown>;
  @IsOptional() @IsObject() contentSeeds?: Record<string, unknown>;
  @IsOptional() @IsString() @MaxLength(60) icon?: string | null;
  @IsOptional() @IsInt() sortOrder?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}

export class CreateCatalogRuleDto {
  @IsString() @MaxLength(80) code!: string;
  @IsString() @MaxLength(160) name!: string;
  @IsOptional() @IsString() description?: string;
  @IsOptional() @IsString() @MaxLength(30) scope?: string;
  @IsOptional() @IsUUID() categoryId?: string;
  @IsOptional() @IsUUID() productTypeId?: string;
  @IsOptional() @IsUUID() brandId?: string;
  @IsOptional() @IsArray() requiredAttributes?: string[];
  @IsOptional() @IsArray() requiredContentSections?: string[];
  @IsOptional() @IsArray() requiredComplianceFields?: string[];
  @IsOptional() @IsArray() requiredMediaRoles?: string[];
  @IsOptional() @IsUUID() defaultTemplateId?: string;
  @IsOptional() @IsInt() minSeoScore?: number;
  @IsOptional() @IsInt() minOverallScore?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() priority?: number;
}

export class UpdateCatalogRuleDto {
  @IsOptional() @IsString() @MaxLength(80) code?: string;
  @IsOptional() @IsString() @MaxLength(160) name?: string;
  @IsOptional() @IsString() description?: string | null;
  @IsOptional() @IsString() @MaxLength(30) scope?: string;
  @IsOptional() @IsUUID() categoryId?: string | null;
  @IsOptional() @IsUUID() productTypeId?: string | null;
  @IsOptional() @IsUUID() brandId?: string | null;
  @IsOptional() @IsArray() requiredAttributes?: string[];
  @IsOptional() @IsArray() requiredContentSections?: string[];
  @IsOptional() @IsArray() requiredComplianceFields?: string[];
  @IsOptional() @IsArray() requiredMediaRoles?: string[];
  @IsOptional() @IsUUID() defaultTemplateId?: string | null;
  @IsOptional() @IsInt() minSeoScore?: number | null;
  @IsOptional() @IsInt() minOverallScore?: number | null;
  @IsOptional() @IsBoolean() isActive?: boolean;
  @IsOptional() @IsInt() priority?: number;
}

export class UpsertBrandDefaultsDto {
  @IsOptional() @IsUUID() defaultProductTypeId?: string | null;
  @IsOptional() @IsUUID() defaultAttributeSetId?: string | null;
  @IsOptional() @IsUUID() defaultTemplateId?: string | null;
  @IsOptional() @IsString() @MaxLength(255) seoTitleTemplate?: string | null;
  @IsOptional() @IsString() seoDescriptionTemplate?: string | null;
  @IsOptional() @IsArray() trustBadges?: string[];
  @IsOptional() @IsString() @MaxLength(10) defaultGstRate?: string | null;
  @IsOptional() @IsString() @MaxLength(20) defaultHsnCode?: string | null;
  @IsOptional() @IsObject() extra?: Record<string, unknown>;
}

export class SetCategoryProductTypeDto {
  @IsUUID() productTypeId!: string;
}

/** Strip undefined keys for clean Drizzle sets */
export function pickDefined<T extends object>(obj: T): Partial<T> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
    if (v !== undefined) out[k] = v;
  }
  return out as Partial<T>;
}
