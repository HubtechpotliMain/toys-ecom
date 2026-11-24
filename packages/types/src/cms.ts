import { z } from 'zod';

export interface AnnouncementItem {
  id: string;
  message: string;
  linkUrl: string | null;
  openInNewTab: boolean;
  isActive: boolean;
  sortOrder: number;
}

export const ANNOUNCEMENT_MESSAGE_MAX = 255;
export const ANNOUNCEMENT_REORDER_MAX = 200;

/**
 * Optional link: the admin form submits "" for an empty field, which must be
 * stored as NULL rather than rejected as "not a URL". Absolute http(s) URLs
 * and site-relative paths ("/offers") are both accepted.
 */
const announcementLink = z.preprocess(
  (v) => (typeof v === 'string' && v.trim() === '' ? null : typeof v === 'string' ? v.trim() : v),
  z
    .string()
    .max(2048, 'Link URL is too long')
    .refine(
      (v) => v.startsWith('/') ? !v.startsWith('//') : /^https?:\/\/\S+$/i.test(v),
      'Link must be an http(s) URL or a path starting with /',
    )
    .nullable()
    .optional(),
);

export const createAnnouncementItemSchema = z.object({
  message: z
    .string({ required_error: 'Message is required' })
    .trim()
    .min(1, 'Message is required')
    .max(ANNOUNCEMENT_MESSAGE_MAX, `Message must be ${ANNOUNCEMENT_MESSAGE_MAX} characters or fewer`),
  linkUrl: announcementLink,
  openInNewTab: z.boolean().default(false),
  isActive: z.boolean().default(true),
  /** Omit to append after the current last row (the server computes it). */
  sortOrder: z.number().int().min(0).max(100_000).optional(),
});

export const updateAnnouncementItemSchema = createAnnouncementItemSchema.partial();

/** Full ordered id list for the reorder endpoint — unique, non-empty, bounded. */
export const reorderAnnouncementItemsSchema = z.object({
  ids: z
    .array(z.string().uuid('Each id must be a valid announcement id'))
    .min(1, 'At least one announcement id is required')
    .max(ANNOUNCEMENT_REORDER_MAX, `Cannot reorder more than ${ANNOUNCEMENT_REORDER_MAX} announcements at once`)
    .refine((ids) => new Set(ids).size === ids.length, 'Announcement ids must not repeat'),
});

export type CreateAnnouncementItemInput = z.infer<typeof createAnnouncementItemSchema>;
export type UpdateAnnouncementItemInput = z.infer<typeof updateAnnouncementItemSchema>;
export type ReorderAnnouncementItemsInput = z.infer<typeof reorderAnnouncementItemsSchema>;

export const createBannerSchema = z.object({
  title: z.string().min(1).max(255),
  imageUrl: z.string().url(),
  linkUrl: z.string().url().optional(),
  sortOrder: z.number().int().default(0),
  isActive: z.boolean().default(true),
});

export const BANNER_POSITIONS = [
  'hero',
  'after_hero_animation',
  'after_train_arrival',
  'before_categories',
  'after_categories',
  'before_featured_products',
  'after_featured_products',
  'before_collections',
  'after_collections',
  'before_brands',
  'after_brands',
  'footer',
  'custom',
] as const;

export type BannerPosition = (typeof BANNER_POSITIONS)[number];

export const BANNER_LAYOUTS = [
  'single',
  'two_column',
  'three_column',
  'four_grid',
  'masonry',
  'slider',
  'carousel',
  'auto_scroll',
] as const;

export type BannerLayout = (typeof BANNER_LAYOUTS)[number];

export const BANNER_LINK_TYPES = [
  'product',
  'category',
  'subcategory',
  'brand',
  'collection',
  'custom',
  'external',
] as const;

export type BannerLinkType = (typeof BANNER_LINK_TYPES)[number];

export const BANNER_ANIMATIONS = [
  'none',
  'fade',
  'slide_left',
  'slide_right',
  'zoom',
  'scale',
  'rotate',
  'parallax',
] as const;

export type BannerAnimation = (typeof BANNER_ANIMATIONS)[number];

export const bannerSliderSettingsSchema = z.object({
  autoplay: z.boolean().default(true),
  loop: z.boolean().default(true),
  delay: z.number().int().min(1000).max(30000).default(5000),
  transitionSpeed: z.number().int().min(100).max(3000).default(500),
  pagination: z.boolean().default(true),
  navigation: z.boolean().default(true),
  touchSwipe: z.boolean().default(true),
  pauseOnHover: z.boolean().default(true),
  keyboard: z.boolean().default(true),
});

export type BannerSliderSettings = z.infer<typeof bannerSliderSettingsSchema>;

export const DEFAULT_SLIDER_SETTINGS: BannerSliderSettings = {
  autoplay: true,
  loop: true,
  delay: 5000,
  transitionSpeed: 500,
  pagination: true,
  navigation: true,
  touchSwipe: true,
  pauseOnHover: true,
  keyboard: true,
};

export const bannerDeviceVisibilitySchema = z.object({
  desktop: z.boolean().default(true),
  tablet: z.boolean().default(true),
  mobile: z.boolean().default(true),
});

export type BannerDeviceVisibility = z.infer<typeof bannerDeviceVisibilitySchema>;

export const bannerDisplayRulesSchema = z.object({
  country: z.array(z.string().length(2)).optional(),
  userType: z.enum(['all', 'guest', 'logged_in']).default('all'),
});

export type BannerDisplayRules = z.infer<typeof bannerDisplayRulesSchema>;

export const createBannerSlotSchema = z.object({
  name: z.string().min(1).max(255),
  position: z.enum(BANNER_POSITIONS).default('hero'),
  customPosition: z.number().int().nullable().optional(),
  layout: z.enum(BANNER_LAYOUTS).default('single'),
  priority: z.number().int().default(0),
  sortOrder: z.number().int().default(0),
  status: z.enum(['active', 'inactive']).default('active'),
  enableTrainSync: z.boolean().default(false),
  delayAfterTrainMs: z
    .union([z.literal(0), z.literal(500), z.literal(1000), z.literal(2000)])
    .default(0),
  sliderSettings: bannerSliderSettingsSchema.partial().optional(),
  deviceVisibility: bannerDeviceVisibilitySchema.partial().optional(),
  displayRules: bannerDisplayRulesSchema.partial().optional(),
});

export const updateBannerSlotSchema = createBannerSlotSchema.partial();

export const createBannerItemSchema = z.object({
  title: z.string().max(255).nullable().optional(),
  subtitle: z.string().max(500).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  badge: z.string().max(100).nullable().optional(),
  offerTag: z.string().max(100).nullable().optional(),
  discountLabel: z.string().max(100).nullable().optional(),
  desktopImageUrl: z.string().min(1),
  tabletImageUrl: z.string().nullable().optional(),
  mobileImageUrl: z.string().nullable().optional(),
  desktopAssetId: z.string().uuid().nullable().optional(),
  tabletAssetId: z.string().uuid().nullable().optional(),
  mobileAssetId: z.string().uuid().nullable().optional(),
  button1Text: z.string().max(100).nullable().optional(),
  button1Link: z.string().max(2000).nullable().optional(),
  button2Text: z.string().max(100).nullable().optional(),
  button2Link: z.string().max(2000).nullable().optional(),
  linkType: z.enum(BANNER_LINK_TYPES).default('custom'),
  linkTargetId: z.string().uuid().nullable().optional(),
  linkUrl: z.string().max(2000).nullable().optional(),
  openInNewTab: z.boolean().default(false),
  textColor: z.string().max(32).nullable().optional(),
  overlayColor: z.string().max(32).nullable().optional(),
  overlayOpacity: z.coerce.number().min(0).max(1).nullable().optional(),
  textAlign: z.enum(['left', 'center', 'right']).default('center'),
  verticalAlign: z.enum(['top', 'center', 'bottom']).default('center'),
  ctaStyle: z.enum(['primary', 'secondary', 'outline', 'ghost']).default('primary'),
  animation: z.enum(BANNER_ANIMATIONS).default('fade'),
  sortOrder: z.number().int().default(0),
  status: z.enum(['active', 'inactive']).default('active'),
  startsAt: z.coerce.date().nullable().optional(),
  endsAt: z.coerce.date().nullable().optional(),
});

export const updateBannerItemSchema = createBannerItemSchema.partial();

export const reorderBannerItemsSchema = z.object({
  itemIds: z.array(z.string().uuid()).min(1),
});

export type CreateBannerSlotInput = z.infer<typeof createBannerSlotSchema>;
export type UpdateBannerSlotInput = z.infer<typeof updateBannerSlotSchema>;
export type CreateBannerItemInput = z.infer<typeof createBannerItemSchema>;
export type UpdateBannerItemInput = z.infer<typeof updateBannerItemSchema>;

export interface BannerItemDto {
  id: string;
  slotId: string;
  title: string | null;
  subtitle: string | null;
  description: string | null;
  badge: string | null;
  offerTag: string | null;
  discountLabel: string | null;
  desktopImageUrl: string;
  tabletImageUrl: string | null;
  /** Stored renditions of each image, when the API found them (additive). */
  desktopImageUrlVariants?: import('./media-variants').ImageVariantMap;
  tabletImageUrlVariants?: import('./media-variants').ImageVariantMap;
  mobileImageUrlVariants?: import('./media-variants').ImageVariantMap;
  mobileImageUrl: string | null;
  desktopAssetId: string | null;
  tabletAssetId: string | null;
  mobileAssetId: string | null;
  button1Text: string | null;
  button1Link: string | null;
  button2Text: string | null;
  button2Link: string | null;
  linkType: BannerLinkType | string;
  linkTargetId: string | null;
  linkUrl: string | null;
  openInNewTab: boolean;
  textColor: string | null;
  overlayColor: string | null;
  overlayOpacity: number | null;
  textAlign: string | null;
  verticalAlign: string | null;
  ctaStyle: string | null;
  animation: BannerAnimation | string | null;
  sortOrder: number;
  status: string;
  startsAt: string | null;
  endsAt: string | null;
  impressionCount?: number;
  clickCount?: number;
}

export interface BannerSlotDto {
  id: string;
  name: string;
  position: BannerPosition | string;
  customPosition: number | null;
  layout: BannerLayout | string;
  priority: number;
  sortOrder: number;
  status: string;
  enableTrainSync: boolean;
  delayAfterTrainMs: number;
  sliderSettings: BannerSliderSettings | Record<string, unknown>;
  deviceVisibility: BannerDeviceVisibility | Record<string, unknown>;
  displayRules: BannerDisplayRules | Record<string, unknown>;
  items: BannerItemDto[];
  itemCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface HomepageBannersPayload {
  slots: BannerSlotDto[];
  byPosition: Record<string, BannerSlotDto[]>;
  trainAnimation: {
    enabled: boolean;
    defaultDelayMs: number;
  };
}

export const createBlogSchema = z.object({
  title: z.string().min(1).max(255),
  slug: z.string().min(1).max(255).optional(),
  content: z.string().min(1),
  excerpt: z.string().max(500).optional(),
  coverImageUrl: z.string().url().optional(),
  isPublished: z.boolean().default(false),
  tagIds: z.array(z.string().uuid()).optional(),
});

export const contactSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  subject: z.string().min(5).max(255),
  message: z.string().min(10).max(5000),
});

export const newsletterSchema = z.object({
  email: z.string().email(),
});

export const shopByCategoryConfigSchema = z.object({
  enabled: z.boolean().default(true),
  heading: z.string().min(1).max(120).default('Shop by Category'),
  subtitle: z
    .string()
    .max(300)
    .default('Choose your next destination and discover toys for every imagination.'),
  maxCategories: z.coerce.number().int().min(1).max(20).default(10),
  desktopColumns: z.coerce.number().int().min(2).max(6).default(5),
  tabletColumns: z.coerce.number().int().min(2).max(5).default(4),
  mobileColumns: z.coerce.number().int().min(2).max(4).default(3),
  padding: z.string().max(80).default('py-16 md:py-24'),
  background: z.string().max(80).default('bg-background'),
});

export const replaceShopByCategorySchema = z.object({
  config: shopByCategoryConfigSchema,
  categoryIds: z.array(z.string().uuid()).max(20),
});

export const headerCategoryNavigationConfigSchema = z.object({
  enabled: z.boolean().default(true),
});

export const replaceHeaderCategoryNavigationSchema = z.object({
  config: headerCategoryNavigationConfigSchema,
  categoryIds: z.array(z.string().uuid()).max(10),
}).superRefine((value, ctx) => {
  if (value.config.enabled && value.categoryIds.length !== 10) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['categoryIds'], message: 'Select exactly 10 categories when enabled.' });
  }
});

export type CreateBannerInput = z.infer<typeof createBannerSchema>;
export type CreateBlogInput = z.infer<typeof createBlogSchema>;
export type ContactInput = z.infer<typeof contactSchema>;
export type ShopByCategoryConfig = z.infer<typeof shopByCategoryConfigSchema>;
export type ReplaceShopByCategoryInput = z.infer<typeof replaceShopByCategorySchema>;
export type HeaderCategoryNavigationConfig = z.infer<typeof headerCategoryNavigationConfigSchema>;
export type ReplaceHeaderCategoryNavigationInput = z.infer<typeof replaceHeaderCategoryNavigationSchema>;

export const DEFAULT_SHOP_BY_CATEGORY_CONFIG: ShopByCategoryConfig = {
  enabled: true,
  heading: 'Shop by Category',
  subtitle: 'Choose your next destination and discover toys for every imagination.',
  maxCategories: 10,
  desktopColumns: 5,
  tabletColumns: 4,
  mobileColumns: 3,
  padding: 'py-16 md:py-24',
  background: 'bg-background',
};

export const DEFAULT_HEADER_CATEGORY_NAVIGATION_CONFIG: HeaderCategoryNavigationConfig = {
  enabled: false,
};

export const trustedBrandsConfigSchema = z.object({
  enabled: z.boolean().default(true),
  heading: z.string().min(1).max(120).default('Trusted Toy Brands'),
  subtitle: z
    .string()
    .max(300)
    .default("Discover toys from the world's most loved brands."),
  theme: z.enum(['cream', 'light', 'yellow', 'dark', 'auto']).default('cream'),
  dualRow: z.boolean().default(true),
  row1Direction: z.enum(['left', 'right']).default('left'),
  row2Direction: z.enum(['left', 'right']).default('right'),
  speedSeconds: z.coerce.number().min(20).max(120).default(50),
  pauseOnHover: z.boolean().default(true),
  gap: z.coerce.number().int().min(8).max(48).default(20),
  cardWidth: z.coerce.number().int().min(140).max(320).default(200),
  showBadge: z.boolean().default(true),
  showCta: z.boolean().default(true),
  showDecorations: z.boolean().default(true),
  padding: z.string().max(80).default('py-16 md:py-24'),
});

export const replaceTrustedBrandsSchema = z.object({
  config: trustedBrandsConfigSchema,
  row1BrandIds: z.array(z.string().uuid()).max(24),
  row2BrandIds: z.array(z.string().uuid()).max(24),
});

export type TrustedBrandsConfig = z.infer<typeof trustedBrandsConfigSchema>;
export type ReplaceTrustedBrandsInput = z.infer<typeof replaceTrustedBrandsSchema>;

export const DEFAULT_TRUSTED_BRANDS_CONFIG: TrustedBrandsConfig = {
  enabled: true,
  heading: 'Trusted Toy Brands',
  subtitle: "Discover toys from the world's favourite brands.",
  theme: 'cream',
  dualRow: true,
  row1Direction: 'left',
  row2Direction: 'right',
  speedSeconds: 42,
  pauseOnHover: true,
  gap: 16,
  cardWidth: 220,
  showBadge: false,
  showCta: true,
  showDecorations: true,
  padding: 'py-24',
};

export interface TrustedBrandCard {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  logoDarkUrl: string | null;
  logoLightUrl: string | null;
  brandColor: string | null;
  categoryBadge: string | null;
  isOfficialPartner: boolean;
  tagline: string | null;
  sortOrder: number;
}

export interface TrustedBrandsPayload extends TrustedBrandsConfig {
  row1: TrustedBrandCard[];
  row2: TrustedBrandCard[];
}

export interface AdminTrustedBrandRow {
  id: string;
  name: string;
  slug: string;
  logoUrl: string | null;
  categoryBadge: string | null;
  isOfficialPartner: boolean;
  showOnHomepage: boolean;
  selectedRow: 0 | 1 | 2;
  sortOrder: number | null;
}

export interface AdminTrustedBrandsPayload {
  sectionId: string | null;
  config: TrustedBrandsConfig;
  brands: AdminTrustedBrandRow[];
}

/** Choose Your Adventure — lifestyle campaign cards */
export const adventureSectionConfigSchema = z.object({
  enabled: z.boolean().default(true),
  heading: z.string().min(1).max(120).default('Choose Your Adventure'),
  subtitle: z
    .string()
    .max(300)
    .default('Discover toys that match every imagination.'),
  viewAllLabel: z.string().max(40).default('View All'),
  viewAllHref: z.string().max(500).default('/explore'),
  showDecorations: z.boolean().default(true),
});

export const adventureCampaignInputSchema = z.object({
  id: z.string().uuid().optional(),
  desktopImageUrl: z.string().max(2000).nullable().optional(),
  mobileImageUrl: z.string().max(2000).nullable().optional(),
  title: z.string().min(1).max(120),
  subtitle: z.string().max(200).nullable().optional(),
  badge: z.string().max(40).nullable().optional(),
  ctaLabel: z.string().max(40).optional().default('Explore'),
  href: z.string().max(500).nullable().optional(),
  collectionId: z.string().uuid().nullable().optional(),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
  isActive: z.boolean().default(true),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  overlayOpacity: z.coerce.number().min(0).max(1).default(0.7),
  textPosition: z.enum(['top', 'center', 'bottom']).default('bottom'),
  accentColor: z.string().max(32).nullable().optional(),
});

export const replaceAdventureSectionSchema = z.object({
  config: adventureSectionConfigSchema,
  campaigns: z.array(adventureCampaignInputSchema).max(24),
});

export type AdventureSectionConfig = z.infer<typeof adventureSectionConfigSchema>;
export type AdventureCampaignInput = z.infer<typeof adventureCampaignInputSchema>;
export type ReplaceAdventureSectionInput = z.infer<typeof replaceAdventureSectionSchema>;

export const DEFAULT_ADVENTURE_SECTION_CONFIG: AdventureSectionConfig = {
  enabled: true,
  heading: 'Choose Your Adventure',
  subtitle: 'Discover toys that match every imagination.',
  viewAllLabel: 'View All',
  viewAllHref: '/explore',
  showDecorations: true,
};

export interface AdventureCampaignCard {
  id: string;
  desktopImageUrl: string | null;
  mobileImageUrl: string | null;
  desktopImageUrlVariants?: import('./media-variants').ImageVariantMap;
  mobileImageUrlVariants?: import('./media-variants').ImageVariantMap;
  title: string;
  subtitle: string | null;
  badge: string | null;
  ctaLabel: string;
  href: string;
  collectionId: string | null;
  sortOrder: number;
  overlayOpacity: number;
  textPosition: 'top' | 'center' | 'bottom';
  accentColor: string | null;
}

export interface AdventureSectionPayload extends AdventureSectionConfig {
  campaigns: AdventureCampaignCard[];
}

export interface AdminAdventureCampaignRow extends AdventureCampaignCard {
  isActive: boolean;
  startsAt: string | null;
  endsAt: string | null;
}

export interface AdminAdventureSectionPayload {
  sectionId: string | null;
  config: AdventureSectionConfig;
  campaigns: AdminAdventureCampaignRow[];
}

export interface HeroSection {
  id: string;
  title: string;
  subtitle: string | null;
  imageUrl: string | null;
  videoUrl: string | null;
  ctaText: string | null;
  ctaLink: string | null;
}

export interface FeaturedReview {
  id: string;
  rating: number;
  title: string | null;
  comment: string;
  createdAt: string;
  authorName: string | null;
  productName: string;
  productSlug: string;
}

export interface HomepageCategoryItem {
  id: string;
  name: string;
  slug: string;
  image: string | null;
  productCount: number;
  sortOrder: number;
}

export interface ShopByCategoryPayload extends ShopByCategoryConfig {
  categories: HomepageCategoryItem[];
}

export interface AdminShopByCategoryCategory {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  productCount: number;
  selected: boolean;
  sortOrder: number | null;
}

export interface AdminShopByCategoryPayload {
  sectionId: string | null;
  config: ShopByCategoryConfig;
  categories: AdminShopByCategoryCategory[];
}

export interface HomepageData {
  banners: Array<{
    id: string;
    title: string;
    imageUrl: string;
    mobileImageUrl: string | null;
    linkUrl: string | null;
  }>;
  hero: HeroSection[];
  sections: Array<{ id: string; type: string; title: string | null; config: string }>;
  categories: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
    productCount: number;
  }>;
  brands: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    logoUrl: string | null;
  }>;
  collections: Array<{
    id: string;
    name: string;
    slug: string;
    description: string | null;
    imageUrl: string | null;
  }>;
  featuredProducts: import('./catalog').ProductListItem[];
  bestSellers: import('./catalog').ProductListItem[];
  newArrivals: import('./catalog').ProductListItem[];
  trendingProducts: import('./catalog').ProductListItem[];
  featuredReviews: FeaturedReview[];
  announcements: AnnouncementItem[];
  shopByCategory: ShopByCategoryPayload | null;
  trustedBrands: TrustedBrandsPayload | null;
  chooseYourAdventure: AdventureSectionPayload | null;
  bannerSlots?: HomepageBannersPayload;
  contentSections?: ContentSectionDto[];
}

// ─── Content Sections ─────────────────────────────────────────────────────────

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

export const SECTION_TYPE_LABELS: Record<SectionType, string> = {
  HERO_BANNER: 'Hero Banner',
  IMAGE_CARD_CAROUSEL: 'Image Card Carousel',
  CATEGORY_CAROUSEL: 'Category Carousel',
  COLLECTION_CAROUSEL: 'Collection Carousel',
  BRAND_CAROUSEL: 'Brand Carousel',
  PRODUCT_CAROUSEL: 'Product Carousel',
  SHOP_BY_AGE: 'Shop by Age',
  SHOP_BY_GENDER: 'Shop by Gender',
  SHOP_BY_OCCASION: 'Shop by Occasion',
  PROMO_BANNER: 'Promo Banner',
  EDITORIAL_BANNER: 'Editorial Banner',
  PRODUCT_GRID: 'Product Grid',
  TRENDING_PRODUCTS: 'Trending Products',
  FLASH_SALE: 'Flash Sale',
  RECOMMENDED_PRODUCTS: 'Recommended Products',
};

export const PLACEMENT_LABELS: Record<SectionPlacement, string> = {
  homepage: 'Homepage',
  category_page: 'Category Page',
  collection_page: 'Collection Page',
  brand_page: 'Brand Page',
  search_page: 'Search Page',
  custom: 'Custom',
};

// ─── Zod Schemas ──────────────────────────────────────────────────────────────

export const contentSectionConfigSchema = z.object({
  showTitle: z.boolean().default(true),
  showSubtitle: z.boolean().default(true),
  desktopColumns: z.number().int().min(1).max(8).optional(),
  mobileColumns: z.number().int().min(1).max(4).optional(),
  cardAspectRatio: z.string().max(20).optional(),
  horizontalScroll: z.boolean().default(true),
  showArrows: z.boolean().default(true),
  cardStyle: z.enum(['rounded', 'sharp', 'pill']).default('rounded'),
  textAlign: z.enum(['left', 'center', 'right']).default('center'),
  padding: z.string().max(80).optional(),
  backgroundColor: z.string().max(50).optional(),
});

export type ContentSectionConfig = z.infer<typeof contentSectionConfigSchema>;

export const createContentSectionSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(255).optional(),
  type: z.enum(SECTION_TYPES),
  title: z.string().max(255).nullable().optional(),
  subtitle: z.string().max(500).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  placement: z.enum(SECTION_PLACEMENTS).default('homepage'),
  status: z.enum(SECTION_STATUSES).default('draft'),
  sortOrder: z.number().int().min(0).default(0),
  startAt: z.coerce.date().nullable().optional(),
  endAt: z.coerce.date().nullable().optional(),
  config: contentSectionConfigSchema.partial().optional(),
  backgroundStyle: z.record(z.string(), z.unknown()).optional(),
});

export const updateContentSectionSchema = createContentSectionSchema.partial();

export const contentSectionItemSchema = z.object({
  title: z.string().max(255).nullable().optional(),
  subtitle: z.string().max(500).nullable().optional(),
  badge: z.string().max(100).nullable().optional(),
  imageUrl: z.string().max(2000).nullable().optional(),
  mobileImageUrl: z.string().max(2000).nullable().optional(),
  imageAssetId: z.string().uuid().nullable().optional(),
  mobileImageAssetId: z.string().uuid().nullable().optional(),
  destinationType: z.enum(DESTINATION_TYPES).nullable().optional(),
  destinationId: z.string().uuid().nullable().optional(),
  customUrl: z.string().max(2000).nullable().optional(),
  openInNewTab: z.boolean().default(false),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const updateContentSectionItemSchema = contentSectionItemSchema.partial();

export const reorderContentSectionsSchema = z.object({
  ids: z.array(z.string().uuid()).min(1),
});

export type CreateContentSectionInput = z.infer<typeof createContentSectionSchema>;
export type UpdateContentSectionInput = z.infer<typeof updateContentSectionSchema>;
export type ContentSectionItemInput = z.infer<typeof contentSectionItemSchema>;
export type UpdateContentSectionItemInput = z.infer<typeof updateContentSectionItemSchema>;

// ─── DTOs ─────────────────────────────────────────────────────────────────────

export interface ContentSectionItemDto {
  id: string;
  sectionId: string;
  title: string | null;
  subtitle: string | null;
  badge: string | null;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  imageAssetId: string | null;
  mobileImageAssetId: string | null;
  destinationType: DestinationType | string | null;
  destinationId: string | null;
  customUrl: string | null;
  resolvedUrl: string | null;
  openInNewTab: boolean;
  sortOrder: number;
  isActive: boolean;
  metadata: Record<string, unknown>;
}

export interface ContentSectionDto {
  id: string;
  name: string;
  slug: string;
  type: SectionType | string;
  title: string | null;
  subtitle: string | null;
  description: string | null;
  placement: SectionPlacement | string;
  status: SectionStatus | string;
  sortOrder: number;
  startAt: string | null;
  endAt: string | null;
  config: Partial<ContentSectionConfig>;
  backgroundStyle: Record<string, unknown>;
  items: ContentSectionItemDto[];
  itemCount?: number;
  createdAt?: string;
  updatedAt?: string;
}

// ─── Age Group (via discoveryDimensions type='age_group') ────────────────────

export interface AgeGroupDto {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
  mobileImageUrl: string | null;
  /** Stored renditions of imageUrl / mobileImageUrl, when the API found them. */
  imageUrlVariants?: import('./media-variants').ImageVariantMap;
  mobileImageUrlVariants?: import('./media-variants').ImageVariantMap;
  description: string | null;
  sortOrder: number;
  isActive: boolean;
  minAge: number | null;
  maxAge: number | null;
  unit: 'months' | 'years' | null;
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalPath: string | null;
}

export const createAgeGroupSchema = z.object({
  name: z.string().min(1).max(255),
  slug: z.string().min(1).max(255).optional(),
  imageUrl: z.string().max(2000).nullable().optional(),
  mobileImageUrl: z.string().max(2000).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  sortOrder: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  minAge: z.number().int().min(0).nullable().optional(),
  maxAge: z.number().int().min(0).nullable().optional(),
  unit: z.enum(['months', 'years']).nullable().optional(),
  seoTitle: z.string().max(255).nullable().optional(),
  seoDescription: z.string().max(1000).nullable().optional(),
});

export const updateAgeGroupSchema = createAgeGroupSchema.partial();

export type CreateAgeGroupInput = z.infer<typeof createAgeGroupSchema>;
export type UpdateAgeGroupInput = z.infer<typeof updateAgeGroupSchema>;
