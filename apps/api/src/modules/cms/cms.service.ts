import {
  forwardRef,
  Inject,
  Injectable,
  BadRequestException,
  ConflictException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { allocateSlug, normalizeSlug, withSlugConflict } from './cms-slug.util';
import {
  DEFAULT_ADVENTURE_SECTION_CONFIG,
  DEFAULT_SHOP_BY_CATEGORY_CONFIG,
  DEFAULT_SITE_CHROME,
  DEFAULT_TRUSTED_BRANDS_CONFIG,
  SITE_CHROME_SETTING_KEY,
  adventureSectionConfigSchema,
  normalizeSiteChromeContact,
  replaceAdventureSectionSchema,
  replaceShopByCategorySchema,
  replaceTrustedBrandsSchema,
  shopByCategoryConfigSchema,
  siteChromeSchema,
  trustedBrandsConfigSchema,
  createAnnouncementItemSchema,
  updateAnnouncementItemSchema,
  reorderAnnouncementItemsSchema,
  type AdventureSectionConfig,
  type AdventureSectionPayload,
  type AnnouncementItem,
  type ShopByCategoryConfig,
  type ShopByCategoryPayload,
  type SiteChromeConfig,
  type TrustedBrandsConfig,
  type TrustedBrandsPayload,
  type HeaderCategoryNavigationConfig,
  DEFAULT_HEADER_CATEGORY_NAVIGATION_CONFIG,
  replaceHeaderCategoryNavigationSchema,
  headerCategoryNavigationConfigSchema,
} from '@repo/types';
import { slugify } from '@repo/utils';
import { isUniqueViolation } from '@repo/database';
import { CatalogService } from '../catalog/catalog.service';
import { ReviewsService } from '../reviews/reviews.service';
import { SettingsService } from '../settings/settings.service';
import { CmsRepository } from './cms.repository';
import { CatalogCacheService, CACHE_TTL } from '../catalog/catalog-cache.service';
import { SearchSyncPublisherService } from '../search/sync/search-sync-publisher.service';
import { PageEngineService } from './engines/page-engine.service';
import { ComponentRegistryService } from './engines/component-registry.service';
import { TemplateEngineService } from './engines/template-engine.service';
import { PersonalizationEngineService, type PersonalizationContext } from './engines/personalization-engine.service';
import { CmsAiEngineService } from './engines/cms-ai-engine.service';
import { LocalizationEngineService } from './engines/localization-engine.service';
import { PreviewTokenService } from './engines/preview-token.service';
import { CmsAnalyticsService } from './engines/cms-analytics.service';
import { CmsCacheInvalidationService } from './engines/cms-cache-invalidation.service';
import type { CmsPageBlock } from './cms.constants';

const DEFAULT_ANNOUNCEMENTS: AnnouncementItem[] = [
  { id: 'default-0', message: '🎁 Free Shipping on Eligible Orders', linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 0 },
  { id: 'default-1', message: '🚚 Fast Delivery Across India',       linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 1 },
  { id: 'default-2', message: '💳 Cash on Delivery Available',       linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 2 },
  { id: 'default-3', message: '↩ Easy Returns',                      linkUrl: null, openInNewTab: false, isActive: true, sortOrder: 3 },
];

/**
 * Deliberately permissive about version/variant nibbles: the point is to keep a
 * value that Postgres cannot parse as a uuid from ever reaching the driver, not
 * to enforce RFC 4122. Rejecting a legitimately stored non-v4 id (seed data,
 * an import) would be a worse failure than letting one through to a clean 404.
 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SHOP_BY_CATEGORY_TYPE = 'shop_by_category';
const TRUSTED_BRANDS_TYPE = 'trusted_brands';
const ADVENTURE_TYPE = 'choose_your_adventure';
const HEADER_CATEGORY_NAVIGATION_TYPE = 'header_category_navigation';

const DEFAULT_ADVENTURE_SEED = [
  { title: 'Build', href: '/explore/interest/building-blocks', ctaLabel: 'Explore' },
  { title: 'Race', href: '/explore/interest/cars-vehicles', ctaLabel: 'Explore' },
  { title: 'Create', href: '/explore/interest/arts-crafts', ctaLabel: 'Explore' },
  { title: 'STEM', href: '/explore/interest/stem-learning', ctaLabel: 'Explore' },
  { title: 'Outdoor', href: '/explore/interest/outdoor-play', ctaLabel: 'Explore' },
] as const;

function parseShopByCategoryConfig(raw: string | null | undefined): ShopByCategoryConfig {
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    return shopByCategoryConfigSchema.parse({
      ...DEFAULT_SHOP_BY_CATEGORY_CONFIG,
      ...parsed,
    });
  } catch {
    return { ...DEFAULT_SHOP_BY_CATEGORY_CONFIG };
  }
}

function parseTrustedBrandsConfig(raw: string | null | undefined): TrustedBrandsConfig {
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    return trustedBrandsConfigSchema.parse({
      ...DEFAULT_TRUSTED_BRANDS_CONFIG,
      ...parsed,
    });
  } catch {
    return { ...DEFAULT_TRUSTED_BRANDS_CONFIG };
  }
}

function parseAdventureConfig(raw: string | null | undefined): AdventureSectionConfig {
  try {
    const parsed = raw ? JSON.parse(raw) : {};
    return adventureSectionConfigSchema.parse({
      ...DEFAULT_ADVENTURE_SECTION_CONFIG,
      ...parsed,
    });
  } catch {
    return { ...DEFAULT_ADVENTURE_SECTION_CONFIG };
  }
}

function parseHeaderCategoryNavigationConfig(raw: string | null | undefined): HeaderCategoryNavigationConfig {
  try {
    return headerCategoryNavigationConfigSchema.parse({
      ...DEFAULT_HEADER_CATEGORY_NAVIGATION_CONFIG,
      ...(raw ? JSON.parse(raw) : {}),
    });
  } catch {
    return { ...DEFAULT_HEADER_CATEGORY_NAVIGATION_CONFIG };
  }
}

@Injectable()
export class CmsService {
  private readonly logger = new Logger(CmsService.name);
  constructor(
    private readonly repo: CmsRepository,
    private readonly catalog: CatalogService,
    private readonly catalogCache: CatalogCacheService,
    private readonly reviews: ReviewsService,
    @Inject(forwardRef(() => SearchSyncPublisherService))
    private readonly searchSync: SearchSyncPublisherService,
    private readonly pages: PageEngineService,
    private readonly components: ComponentRegistryService,
    private readonly templates: TemplateEngineService,
    private readonly personalization: PersonalizationEngineService,
    private readonly cmsAi: CmsAiEngineService,
    private readonly localization: LocalizationEngineService,
    private readonly previewTokens: PreviewTokenService,
    private readonly analytics: CmsAnalyticsService,
    private readonly cacheInvalidation: CmsCacheInvalidationService,
    private readonly settings: SettingsService,
  ) {}

  private bumpCache(source: string, actorId?: string) {
    void this.cacheInvalidation.invalidateContent(source, actorId);
  }

  getHomepage() {
    return Promise.all([this.repo.listBanners(), this.repo.listHero(), this.repo.listHomepage()]);
  }

  async getShopByCategory(): Promise<ShopByCategoryPayload> {
    try {
      return await this.loadShopByCategory();
    } catch (err) {
      // Missing table / migrate not run — never take down the homepage
      console.error('[cms] getShopByCategory failed', err);
      return { ...DEFAULT_SHOP_BY_CATEGORY_CONFIG, enabled: false, categories: [] };
    }
  }

  async getHeaderCategoryNavigation() {
    let [section] = await this.repo.findHomepageSectionByType(HEADER_CATEGORY_NAVIGATION_TYPE);
    if (!section) {
      return { ...DEFAULT_HEADER_CATEGORY_NAVIGATION_CONFIG, categories: [] };
    }

    const config = parseHeaderCategoryNavigationConfig(section.config);
    if (!config.enabled || !section.isActive) {
      return { ...config, enabled: false, categories: [] };
    }

    const rows = await this.repo.listHeaderCategoryItems(section.id);
    const subcategories = await this.repo.listHeaderCategorySubcategories(rows.map((row) => row.id));
    const subcategoriesByCategory = new Map<string, typeof subcategories>();
    for (const subcategory of subcategories) {
      const existing = subcategoriesByCategory.get(subcategory.categoryId) ?? [];
      existing.push(subcategory);
      subcategoriesByCategory.set(subcategory.categoryId, existing);
    }

    return {
      ...config,
      categories: rows.map((row) => ({
        ...row,
        // Names are admin-entered; trailing spaces were reaching the storefront chips.
        name: row.name.trim(),
        subcategories: (subcategoriesByCategory.get(row.id) ?? []).map((sub) => ({ ...sub, name: sub.name.trim() })),
      })),
    };
  }

  async getAdminHeaderCategoryNavigation() {
    let [section] = await this.repo.findHomepageSectionByType(HEADER_CATEGORY_NAVIGATION_TYPE);
    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: HEADER_CATEGORY_NAVIGATION_TYPE,
        title: 'Header Category Navigation',
        config: JSON.stringify(DEFAULT_HEADER_CATEGORY_NAVIGATION_CONFIG),
        sortOrder: 5,
        isActive: false,
      });
      section = created!;
    }
    const config = parseHeaderCategoryNavigationConfig(section.config);
    const categories = await this.repo.listHeaderCategoryItems(section.id);
    return {
      sectionId: section.id,
      config,
      categories,
    };
  }

  async replaceHeaderCategoryNavigation(body: unknown) {
    const input = replaceHeaderCategoryNavigationSchema.parse(body);
    const uniqueIds = new Set(input.categoryIds);
    if (uniqueIds.size !== input.categoryIds.length) throw new BadRequestException('Header navigation categories must be unique.');
    const activeRows = await this.repo.listActiveCategoryIdsByIds(input.categoryIds);
    if (activeRows.length !== input.categoryIds.length) throw new BadRequestException('Header navigation contains an inactive or invalid category.');
    let [section] = await this.repo.findHomepageSectionByType(HEADER_CATEGORY_NAVIGATION_TYPE);
    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: HEADER_CATEGORY_NAVIGATION_TYPE,
        title: 'Header Category Navigation',
        config: JSON.stringify(input.config),
        sortOrder: 5,
        isActive: input.config.enabled,
      });
      section = created!;
    } else {
      await this.repo.updateHomepage(section.id, {
        config: JSON.stringify(input.config),
        isActive: input.config.enabled,
      });
    }
    await this.repo.replaceHomepageCategoryItems(section.id, input.categoryIds);
    this.bumpCache('header_category_navigation');
    void this.cacheInvalidation.revalidateStorefront(['header-category-navigation']);
    return this.getAdminHeaderCategoryNavigation();
  }

  private async loadShopByCategory(): Promise<ShopByCategoryPayload> {
    let [section] = await this.repo.findHomepageSectionByType(SHOP_BY_CATEGORY_TYPE);

    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: SHOP_BY_CATEGORY_TYPE,
        title: DEFAULT_SHOP_BY_CATEGORY_CONFIG.heading,
        config: JSON.stringify(DEFAULT_SHOP_BY_CATEGORY_CONFIG),
        sortOrder: 30,
        isActive: true,
      });
      section = created!;
    }

    const config = parseShopByCategoryConfig(section.config);
    const enabled = config.enabled && section.isActive;

    if (!enabled) {
      return { ...config, enabled: false, categories: [] };
    }

    let rows = await this.repo.listShopByCategoryItems(section.id, config.maxCategories);

    // Bootstrap: no mappings yet — attach top active categories once
    if (rows.length === 0) {
      const activeIds = await this.repo.listActiveCategoryIds(config.maxCategories);
      if (activeIds.length > 0) {
        await this.repo.replaceHomepageCategoryItems(section.id, activeIds);
        rows = await this.repo.listShopByCategoryItems(section.id, config.maxCategories);
      }
    }

    return {
      ...config,
      enabled: true,
      categories: rows.map((row) => ({
        id: row.id,
        name: row.name,
        slug: row.slug,
        image: row.image,
        productCount: Number(row.productCount ?? 0),
        sortOrder: row.sortOrder,
      })),
    };
  }

  /**
   * Cached homepage payload.
   *
   * The build below is roughly 35 queries. It is identical for every visitor,
   * yet ran in full on every request — the controller had no Cache-Control
   * anywhere and this method had no Redis cache, unlike its catalog
   * equivalents. Single-flight in CatalogCacheService also means a TTL boundary
   * collapses to one build rather than a herd.
   */
  async getHomepageData() {
    return this.catalogCache.getOrSet('homepage:v1', CACHE_TTL.SHORT, () =>
      this.buildHomepageData(),
    );
  }

  private async buildHomepageData() {
    const [banners, hero, sections, announcementData] = await Promise.all([
      this.repo.listBanners(),
      this.repo.listHero(),
      this.repo.listHomepage(),
      this.repo.listActiveAnnouncementItems(),
    ]);

    // Isolated so CMS/mapping failures never blank the whole homepage. Isolated
    // does not mean sequential, though: these three share no data, and awaiting
    // them one after another cost three extra round-trip waves (two queries
    // each) before the product rails below could even start.
    const [shopByCategory, trustedBrands, chooseYourAdventure] = await Promise.all([
      this.getShopByCategory(),
      this.getTrustedBrands(),
      this.getChooseYourAdventure(),
    ]);

    // Isolate brands: missing sort_order (or brands query failure) must not
    // take down categories / product rails via Promise.all.
    const brandsPromise = this.catalog.listBrands().catch((err) => {
      console.error('[cms] listBrands failed — homepage continues without brands', err);
      return [];
    });

    const [
      categories,
      brands,
      collections,
      featuredProducts,
      bestSellers,
      newArrivals,
      trendingProducts,
      featuredReviews,
    ] = await Promise.all([
      this.catalog.listCategoriesWithCounts(8),
      brandsPromise,
      this.catalog.listCollections(6),
      this.catalog.getFeaturedProducts(12),
      this.catalog.getBestSellers(12),
      this.catalog.getNewArrivals(12),
      this.catalog.getTrendingProducts(12),
      this.reviews.listFeatured(6),
    ]);

    const announcements: AnnouncementItem[] = announcementData.length > 0
      ? announcementData.map((a) => ({
          id: a.id,
          message: a.message,
          linkUrl: a.linkUrl ?? null,
          openInNewTab: a.openInNewTab,
          isActive: a.isActive,
          sortOrder: a.sortOrder,
        }))
      : DEFAULT_ANNOUNCEMENTS;

    return {
      banners,
      hero,
      sections,
      categories,
      brands: brands.slice(0, 12),
      collections,
      featuredProducts,
      bestSellers,
      newArrivals,
      trendingProducts,
      featuredReviews,
      announcements,
      shopByCategory,
      trustedBrands,
      chooseYourAdventure,
    };
  }

  // ─── Announcement Items ────────────────────────────────────────────────────

  listPublicAnnouncementItems(): Promise<AnnouncementItem[]> {
    return this.repo.listActiveAnnouncementItems().then((rows) =>
      rows.length > 0
        ? rows.map((a) => ({
            id: a.id,
            message: a.message,
            linkUrl: a.linkUrl ?? null,
            openInNewTab: a.openInNewTab,
            isActive: a.isActive,
            sortOrder: a.sortOrder,
          }))
        : DEFAULT_ANNOUNCEMENTS,
    );
  }

  listAdminAnnouncementItems() {
    return this.repo.listAllAnnouncementItems();
  }

  /**
   * Every announcement mutation must reach the storefront through the
   * existing cache layers, or "changes take effect immediately" is false:
   * the homepage payload is cached under `catalog:homepage:v1` (60s) and the
   * storefront fetches `/homepage/announcement-bar` with a 60s ISR tag.
   * Same pattern as replaceHeaderCategoryNavigation(); fire-and-forget so a
   * cache outage never fails the save.
   */
  private bumpAnnouncementCaches(source: string) {
    this.bumpCache(source);
    void this.cacheInvalidation.revalidateStorefront(['announcement-bar', 'homepage']);
  }

  /** The partial unique index (0078) rejects a second live row with the same message. */
  private static announcementConflict(err: unknown): never {
    if (isUniqueViolation(err)) {
      throw new ConflictException({
        message: 'An announcement with this message already exists.',
        error: 'ANNOUNCEMENT_DUPLICATE',
        details: [{ field: 'message', message: 'An announcement with this message already exists.' }],
      });
    }
    throw err;
  }

  async createAnnouncementItem(body: unknown) {
    const data = createAnnouncementItemSchema.parse(body);
    const sortOrder = data.sortOrder ?? (await this.repo.nextAnnouncementSortOrder());
    const [item] = await this.repo
      .createAnnouncementItem({
        message: data.message,
        linkUrl: data.linkUrl ?? null,
        openInNewTab: data.openInNewTab ?? false,
        sortOrder,
        isActive: data.isActive ?? true,
      })
      .catch(CmsService.announcementConflict);
    this.bumpAnnouncementCaches('announcement_create');
    return item;
  }

  async updateAnnouncementItem(id: string, body: unknown) {
    const data = updateAnnouncementItemSchema.parse(body);
    const patch = {
      ...(data.message !== undefined && { message: data.message }),
      ...(data.linkUrl !== undefined && { linkUrl: data.linkUrl ?? null }),
      ...(data.openInNewTab !== undefined && { openInNewTab: data.openInNewTab }),
      ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
    };
    if (Object.keys(patch).length === 0) {
      throw new BadRequestException('Nothing to update');
    }
    const [item] = await this.repo
      .updateAnnouncementItem(id, patch)
      .catch(CmsService.announcementConflict);
    if (!item) throw new NotFoundException('Announcement not found');
    this.bumpAnnouncementCaches('announcement_update');
    return item;
  }

  async deleteAnnouncementItem(id: string) {
    const [item] = await this.repo.softDeleteAnnouncementItem(id);
    if (!item) throw new NotFoundException('Announcement not found');
    this.bumpAnnouncementCaches('announcement_delete');
    return item;
  }

  /**
   * Atomic full reorder. Positions are the index in `ids`; any live row the
   * admin's list did not know about (created concurrently) is appended after
   * the block in its previous relative order so the result stays a
   * deterministic 0..n-1 sequence rather than 0,0,1,1.
   */
  async reorderAnnouncementItems(body: unknown) {
    const { ids } = reorderAnnouncementItemsSchema.parse(body);
    const live = await this.repo.listAllAnnouncementItems();
    const known = new Set(live.map((r) => r.id));
    const unknown = ids.filter((id) => !known.has(id));
    if (unknown.length) {
      throw new BadRequestException({
        message: 'Some announcements no longer exist. Refresh the list and try again.',
        error: 'ANNOUNCEMENT_STALE',
      });
    }
    const listed = new Set(ids);
    const trailing = live.filter((r) => !listed.has(r.id)).map((r) => r.id);
    await this.repo.reorderAnnouncementItems([...ids, ...trailing]);
    this.bumpAnnouncementCaches('announcement_reorder');
    return { success: true, count: ids.length + trailing.length };
  }

  // ──────────────────────────────────────────────────────────────────────────

  async getAdminShopByCategory() {
    let [section] = await this.repo.findHomepageSectionByType(SHOP_BY_CATEGORY_TYPE);

    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: SHOP_BY_CATEGORY_TYPE,
        title: DEFAULT_SHOP_BY_CATEGORY_CONFIG.heading,
        config: JSON.stringify(DEFAULT_SHOP_BY_CATEGORY_CONFIG),
        sortOrder: 30,
        isActive: true,
      });
      section = created!;
    }

    const config = parseShopByCategoryConfig(section.config);
    const categories = await this.repo.listAllCategoriesWithSelection(section.id);

    const sorted = [...categories].sort((a, b) => {
      if (a.selected && b.selected) {
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      }
      if (a.selected) return -1;
      if (b.selected) return 1;
      return a.name.localeCompare(b.name);
    });

    return {
      sectionId: section.id,
      config,
      categories: sorted.map((c) => ({
        id: c.id,
        name: c.name,
        slug: c.slug,
        imageUrl: c.imageUrl,
        productCount: Number(c.productCount ?? 0),
        selected: Boolean(c.selected),
        sortOrder: c.sortOrder == null ? null : Number(c.sortOrder),
      })),
    };
  }

  async replaceShopByCategory(body: unknown) {
    const input = replaceShopByCategorySchema.parse(body);
    let [section] = await this.repo.findHomepageSectionByType(SHOP_BY_CATEGORY_TYPE);

    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: SHOP_BY_CATEGORY_TYPE,
        title: input.config.heading,
        config: JSON.stringify(input.config),
        sortOrder: 30,
        isActive: input.config.enabled,
      });
      section = created!;
    } else {
      await this.repo.updateHomepage(section.id, {
        title: input.config.heading,
        config: JSON.stringify(input.config),
        isActive: input.config.enabled,
      });
    }

    const limitedIds = input.categoryIds.slice(0, input.config.maxCategories);
    await this.repo.replaceHomepageCategoryItems(section.id, limitedIds);
    this.bumpCache('homepage_categories');
    return this.getAdminShopByCategory();
  }

  async getTrustedBrands(): Promise<TrustedBrandsPayload> {
    try {
      return await this.loadTrustedBrands();
    } catch (err) {
      console.error('[cms] getTrustedBrands failed', err);
      return { ...DEFAULT_TRUSTED_BRANDS_CONFIG, enabled: false, row1: [], row2: [] };
    }
  }

  private mapTrustedCard(row: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    logoDarkUrl: string | null;
    logoLightUrl: string | null;
    brandColor: string | null;
    categoryBadge: string | null;
    isOfficialPartner: boolean;
    description?: string | null;
    sortOrder: number;
  }) {
    const raw = (row.description ?? '').replace(/<[^>]+>/g, ' ').trim();
    const tagline =
      raw.split(/[.!?]/).map((s) => s.trim()).find((s) => s.length > 0)?.slice(0, 60) ??
      (row.isOfficialPartner ? 'Official Partner' : 'Play favourites');
    return {
      id: row.id,
      name: row.name,
      slug: row.slug,
      logoUrl: row.logoUrl,
      logoDarkUrl: row.logoDarkUrl,
      logoLightUrl: row.logoLightUrl,
      brandColor: row.brandColor,
      categoryBadge: row.categoryBadge,
      isOfficialPartner: Boolean(row.isOfficialPartner),
      tagline,
      sortOrder: row.sortOrder,
    };
  }

  private async loadTrustedBrands(): Promise<TrustedBrandsPayload> {
    let [section] = await this.repo.findHomepageSectionByType(TRUSTED_BRANDS_TYPE);

    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: TRUSTED_BRANDS_TYPE,
        title: DEFAULT_TRUSTED_BRANDS_CONFIG.heading,
        config: JSON.stringify(DEFAULT_TRUSTED_BRANDS_CONFIG),
        sortOrder: 40,
        isActive: true,
      });
      section = created!;
    }

    const config = parseTrustedBrandsConfig(section.config);
    if (!config.enabled || !section.isActive) {
      return { ...config, enabled: false, row1: [], row2: [] };
    }

    let rows = await this.repo.listTrustedBrandItems(section.id);

    if (rows.length === 0) {
      const brands = await this.catalog.listBrands().catch(() => []);
      const featured = brands.filter((b: { showOnHomepage?: boolean }) => b.showOnHomepage);
      const pool = (featured.length > 0 ? featured : brands).slice(0, 12);
      if (pool.length > 0) {
        const mid = Math.ceil(pool.length / 2);
        await this.repo.replaceHomepageBrandItems(section.id, [
          ...pool.slice(0, mid).map((b: { id: string }, i: number) => ({
            brandId: b.id,
            row: 1,
            sortOrder: i,
          })),
          ...pool.slice(mid).map((b: { id: string }, i: number) => ({
            brandId: b.id,
            row: 2,
            sortOrder: i,
          })),
        ]);
        rows = await this.repo.listTrustedBrandItems(section.id);
      }
    }

    const row1 = rows.filter((r) => r.row === 1).map((r) => this.mapTrustedCard(r));
    const row2 = config.dualRow
      ? rows.filter((r) => r.row === 2).map((r) => this.mapTrustedCard(r))
      : [];

    return { ...config, enabled: true, row1, row2 };
  }

  async getAdminTrustedBrands() {
    let [section] = await this.repo.findHomepageSectionByType(TRUSTED_BRANDS_TYPE);

    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: TRUSTED_BRANDS_TYPE,
        title: DEFAULT_TRUSTED_BRANDS_CONFIG.heading,
        config: JSON.stringify(DEFAULT_TRUSTED_BRANDS_CONFIG),
        sortOrder: 40,
        isActive: true,
      });
      section = created!;
    }

    const config = parseTrustedBrandsConfig(section.config);
    const brands = await this.repo.listAllBrandsWithTrustedSelection(section.id);

    const sorted = [...brands].sort((a, b) => {
      const aSel = a.selectedRow != null ? 1 : 0;
      const bSel = b.selectedRow != null ? 1 : 0;
      if (aSel && bSel) {
        if ((a.selectedRow ?? 0) !== (b.selectedRow ?? 0)) {
          return (a.selectedRow ?? 0) - (b.selectedRow ?? 0);
        }
        return (a.sortOrder ?? 0) - (b.sortOrder ?? 0);
      }
      if (aSel) return -1;
      if (bSel) return 1;
      return a.name.localeCompare(b.name);
    });

    return {
      sectionId: section.id,
      config,
      brands: sorted.map((b) => ({
        id: b.id,
        name: b.name,
        slug: b.slug,
        logoUrl: b.logoUrl,
        categoryBadge: b.categoryBadge,
        isOfficialPartner: Boolean(b.isOfficialPartner),
        showOnHomepage: Boolean(b.showOnHomepage),
        selectedRow: (b.selectedRow === 1 || b.selectedRow === 2 ? b.selectedRow : 0) as 0 | 1 | 2,
        sortOrder: b.sortOrder == null ? null : Number(b.sortOrder),
      })),
    };
  }

  async replaceTrustedBrands(body: unknown) {
    const input = replaceTrustedBrandsSchema.parse(body);
    let [section] = await this.repo.findHomepageSectionByType(TRUSTED_BRANDS_TYPE);

    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: TRUSTED_BRANDS_TYPE,
        title: input.config.heading,
        config: JSON.stringify(input.config),
        sortOrder: 40,
        isActive: input.config.enabled,
      });
      section = created!;
    } else {
      await this.repo.updateHomepage(section.id, {
        title: input.config.heading,
        config: JSON.stringify(input.config),
        isActive: input.config.enabled,
      });
    }

    const items = [
      ...input.row1BrandIds.map((brandId, sortOrder) => ({ brandId, row: 1, sortOrder })),
      ...input.row2BrandIds.map((brandId, sortOrder) => ({ brandId, row: 2, sortOrder })),
    ];
    await this.repo.replaceHomepageBrandItems(section.id, items);
    this.bumpCache('homepage_trusted_brands');
    return this.getAdminTrustedBrands();
  }

  async getChooseYourAdventure(): Promise<AdventureSectionPayload> {
    try {
      return await this.loadChooseYourAdventure();
    } catch (err) {
      console.error('[cms] getChooseYourAdventure failed', err);
      return { ...DEFAULT_ADVENTURE_SECTION_CONFIG, enabled: false, campaigns: [] };
    }
  }

  private resolveAdventureHref(row: {
    href: string | null;
    collectionId: string | null;
    collectionSlug: string | null;
  }): string {
    if (row.collectionId && row.collectionSlug) {
      return `/collections/${row.collectionSlug}`;
    }
    if (row.href?.trim()) return row.href.trim();
    return '/explore';
  }

  private isAdventureLive(row: {
    isActive: boolean;
    startsAt: Date | null;
    endsAt: Date | null;
  }, now = new Date()): boolean {
    if (!row.isActive) return false;
    if (row.startsAt && row.startsAt > now) return false;
    if (row.endsAt && row.endsAt < now) return false;
    return true;
  }

  private mapAdventureCard(row: {
    id: string;
    desktopImageUrl: string | null;
    mobileImageUrl: string | null;
    title: string;
    subtitle: string | null;
    badge: string | null;
    ctaLabel: string;
    href: string | null;
    collectionId: string | null;
    collectionSlug: string | null;
    sortOrder: number;
    overlayOpacity: number;
    textPosition: string;
    accentColor: string | null;
  }) {
    const textPosition =
      row.textPosition === 'top' || row.textPosition === 'center' || row.textPosition === 'bottom'
        ? row.textPosition
        : 'bottom';
    return {
      id: row.id,
      desktopImageUrl: row.desktopImageUrl,
      mobileImageUrl: row.mobileImageUrl,
      title: row.title,
      subtitle: row.subtitle,
      badge: row.badge,
      ctaLabel: row.ctaLabel ?? '',
      href: this.resolveAdventureHref(row),
      collectionId: row.collectionId,
      sortOrder: row.sortOrder,
      overlayOpacity: Math.min(1, Math.max(0, (row.overlayOpacity ?? 70) / 100)),
      textPosition: textPosition as 'top' | 'center' | 'bottom',
      accentColor: row.accentColor,
    };
  }

  private async ensureAdventureSection() {
    let [section] = await this.repo.findHomepageSectionByType(ADVENTURE_TYPE);
    if (!section) {
      const [created] = await this.repo.createHomepage({
        type: ADVENTURE_TYPE,
        title: DEFAULT_ADVENTURE_SECTION_CONFIG.heading,
        config: JSON.stringify(DEFAULT_ADVENTURE_SECTION_CONFIG),
        sortOrder: 35,
        isActive: true,
      });
      section = created!;
    }
    return section;
  }

  private async loadChooseYourAdventure(): Promise<AdventureSectionPayload> {
    const section = await this.ensureAdventureSection();
    const config = parseAdventureConfig(section.config);
    if (!config.enabled || !section.isActive) {
      return { ...config, enabled: false, campaigns: [] };
    }

    let rows = await this.repo.listAdventureItems(section.id);
    if (rows.length === 0) {
      await this.repo.replaceAdventureItems(
        section.id,
        DEFAULT_ADVENTURE_SEED.map((seed, sortOrder) => ({
          title: seed.title,
          badge: null,
          ctaLabel: seed.ctaLabel,
          href: seed.href,
          sortOrder,
          isActive: true,
          overlayOpacity: 45,
          textPosition: 'bottom',
          accentColor: '#FFD400',
        })),
      );
      rows = await this.repo.listAdventureItems(section.id);
    }

    const now = new Date();
    const campaigns = rows
      .filter((r) => this.isAdventureLive(r, now))
      .map((r) => this.mapAdventureCard(r));

    return { ...config, enabled: true, campaigns };
  }

  async getAdminChooseYourAdventure() {
    const section = await this.ensureAdventureSection();
    const config = parseAdventureConfig(section.config);
    const rows = await this.repo.listAdventureItems(section.id);

    return {
      sectionId: section.id,
      config,
      campaigns: rows.map((r) => ({
        ...this.mapAdventureCard(r),
        isActive: Boolean(r.isActive),
        startsAt: r.startsAt ? r.startsAt.toISOString() : null,
        endsAt: r.endsAt ? r.endsAt.toISOString() : null,
      })),
    };
  }

  async replaceChooseYourAdventure(body: unknown) {
    const input = replaceAdventureSectionSchema.parse(body);
    const section = await this.ensureAdventureSection();

    await this.repo.updateHomepage(section.id, {
      title: input.config.heading,
      config: JSON.stringify(input.config),
      isActive: input.config.enabled,
    });

    await this.repo.replaceAdventureItems(
      section.id,
      input.campaigns.map((c, index) => ({
        desktopImageUrl: c.desktopImageUrl ?? null,
        mobileImageUrl: c.mobileImageUrl ?? null,
        title: c.title,
        subtitle: c.subtitle ?? null,
        badge: c.badge ?? null,
        ctaLabel: (c.ctaLabel ?? '').trim(),
        href: c.href ?? null,
        collectionId: c.collectionId ?? null,
        sortOrder: c.sortOrder ?? index,
        isActive: c.isActive ?? true,
        startsAt: c.startsAt ? new Date(c.startsAt) : null,
        endsAt: c.endsAt ? new Date(c.endsAt) : null,
        overlayOpacity: Math.round((c.overlayOpacity ?? 0.7) * 100),
        textPosition: c.textPosition ?? 'bottom',
        accentColor: c.accentColor ?? null,
      })),
    );

    this.bumpCache('homepage_choose_your_adventure');
    return this.getAdminChooseYourAdventure();
  }

  listBlogs() { return this.repo.listBlogs(); }
  async getBlog(slug: string) {
    const [b] = await this.repo.findPublishedBlog(slug);
    if (!b) throw new NotFoundException('Blog not found');
    void this.analytics.track({
      entityType: 'blog',
      entityId: String(b.id),
      eventType: 'blog_view',
      path: `/blog/${slug}`,
    });
    return b;
  }
  async createBlog(data: Record<string, unknown>) {
    const isTaken = async (candidate: string) => {
      const [existing] = await this.repo.findBlogBySlugAny(candidate);
      return Boolean(existing);
    };
    let slug: string;
    if (data.slug) {
      slug = normalizeSlug(String(data.slug));
      if (await isTaken(slug)) {
        throw new ConflictException('That URL slug is already in use. Choose a different one.');
      }
    } else {
      slug = await allocateSlug(String(data.title ?? ''), isTaken, { fallback: 'post' });
    }

    const [b] = await withSlugConflict(() =>
      this.repo.createBlog({ ...data, slug, publishedAt: data.isPublished ? new Date() : null } as never),
    );
    this.bumpCache('create_blog');
    void this.searchSync.publishUpsert('blog', b!.id, 'cms');
    if (b?.isPublished) await this.cacheInvalidation.onBlogChanged(b as never);
    return b;
  }

  /**
   * `blogs.id` is a uuid column, so any non-uuid path param reaches Postgres as
   * `WHERE id = 'new'` and comes back as 22P02 — an unhandled driver error that
   * the admin saw as a bare "Server error (500)". The admin used to call
   * /admin/blogs/new/publish before the draft existed and hit exactly this.
   *
   * A route addressing a blog that cannot exist is a 404, the same answer a
   * well-formed but unknown id gets, so the two behave alike.
   */
  private assertBlogId(id: string): void {
    if (!UUID_RE.test(id)) throw new NotFoundException('Blog not found');
  }

  async updateBlog(id: string, data: Record<string, unknown>) {
    this.assertBlogId(id);
    const [existing] = await this.repo.findBlogById(id);
    if (!existing) throw new NotFoundException('Blog not found');

    const patch: Record<string, unknown> = { ...data };
    if (data.isPublished !== undefined) {
      if (data.isPublished) {
        patch.publishedAt = existing.publishedAt ?? new Date();
      } else {
        patch.publishedAt = null;
      }
    } else {
      delete patch.publishedAt;
    }

    if (data.slug !== undefined && data.slug !== null) {
      const nextSlug = normalizeSlug(String(data.slug));
      if (nextSlug !== existing.slug) {
        const [clash] = await this.repo.findBlogBySlugAny(nextSlug);
        if (clash && clash.id !== id) {
          throw new ConflictException('That URL slug is already in use. Choose a different one.');
        }
      }
      patch.slug = nextSlug;
    }

    const [b] = await withSlugConflict(() => this.repo.updateBlog(id, patch as never));
    if (!b) throw new NotFoundException('Blog not found');
    this.bumpCache('update_blog');
    void this.searchSync.publishUpsert('blog', id, 'cms');
    await this.cacheInvalidation.onBlogChanged(b as never);
    return b;
  }

  /** Explicit publish action — idempotent, sets publishedAt only on first publish. */
  async publishBlog(id: string) {
    this.assertBlogId(id);
    const [existing] = await this.repo.findBlogById(id);
    if (!existing) throw new NotFoundException('Blog not found');

    if (!existing.title?.trim()) throw new BadRequestException('Blog title is required before publishing.');
    if (!existing.content?.trim()) throw new BadRequestException('Blog body content is required before publishing.');
    if (!existing.slug?.trim()) throw new BadRequestException('Blog slug is required before publishing.');

    const publishedAt = existing.isPublished && existing.publishedAt
      ? existing.publishedAt   // already published — preserve original date
      : new Date();

    const [b] = await this.repo.updateBlog(id, { isPublished: true, publishedAt } as never);
    if (!b) throw new NotFoundException('Blog not found');
    this.bumpCache('publish_blog');
    void this.searchSync.publishUpsert('blog', id, 'cms');
    // Blogs never triggered storefront revalidation, so a published post could
    // sit behind ISR for up to 60s with no way to force it through.
    await this.cacheInvalidation.onBlogChanged(b as never);
    return b;
  }

  /** Explicit unpublish action — idempotent, clears publishedAt. */
  async unpublishBlog(id: string) {
    this.assertBlogId(id);
    const [existing] = await this.repo.findBlogById(id);
    if (!existing) throw new NotFoundException('Blog not found');

    const [b] = await this.repo.updateBlog(id, { isPublished: false, publishedAt: null } as never);
    if (!b) throw new NotFoundException('Blog not found');
    this.bumpCache('unpublish_blog');
    void this.searchSync.publishUpsert('blog', id, 'cms');
    await this.cacheInvalidation.onBlogChanged(b as never);
    return b;
  }

  listFaqs() { return this.repo.listFaqs(); }
  async createBanner(d: Record<string, unknown>) {
    const row = await this.repo.createBanner(d as never);
    this.bumpCache('create_banner');
    return row;
  }
  async updateBanner(id: string, d: Record<string, unknown>) {
    const row = await this.repo.updateBanner(id, d as never);
    this.bumpCache('update_banner');
    return row;
  }
  async deleteBanner(id: string) {
    const [b] = await this.repo.softDeleteBanner(id);
    if (!b) throw new NotFoundException('Banner not found');
    this.bumpCache('delete_banner');
    return b;
  }
  listAllBanners(q?: string) { return this.repo.listAllBanners(q); }
  listAllBlogs(q?: string) { return this.repo.listAllBlogs(q); }
  async deleteBlog(id: string) {
    this.assertBlogId(id);
    const [b] = await this.repo.softDeleteBlog(id);
    if (!b) throw new NotFoundException('Blog not found');
    this.bumpCache('delete_blog');
    void this.searchSync.publishDelete('blog', id, 'cms');
    await this.cacheInvalidation.onBlogChanged({ ...b, isPublished: false } as never);
    return b;
  }
  async getAdminHomepage() {
    const [banners, hero, sections] = await Promise.all([
      this.repo.listAllBanners(),
      this.repo.listAllHero(),
      this.repo.listAllHomepage(),
    ]);
    return { banners, hero, sections };
  }
  async replaceHomepageSections(body: Record<string, unknown>) {
    const sections = Array.isArray(body.sections) ? body.sections as Array<Record<string, unknown>> : [];
    for (const section of sections) {
      if (typeof section.id === 'string') {
        await this.repo.updateHomepage(section.id, section as never);
      }
    }
    this.bumpCache('replace_homepage_sections');
    return this.getAdminHomepage();
  }
  createHero(d: Record<string, unknown>) { return this.repo.createHero(d as never); }
  createFaq(d: Record<string, unknown>) { return this.repo.createFaq(d as never); }
  submitContact(d: Record<string, unknown>) { return this.repo.createContact(d as never); }
  listContacts() { return this.repo.listContacts(); }

  // ─── Experience Platform (Phase 14.1) ───────────────────────────────────────

  getCmsOverview() { return this.repo.getCmsOverview(); }

  listCmsPages(opts?: { q?: string; pageType?: string; status?: string; page?: number; limit?: number }) {
    const limit = opts?.limit ?? 50;
    const offset = ((opts?.page ?? 1) - 1) * limit;
    return this.pages.list({ q: opts?.q, pageType: opts?.pageType, status: opts?.status, limit, offset });
  }

  getCmsPage(id: string) { return this.pages.getById(id); }
  async getPublishedPage(slug: string, opts?: { locale?: string; segments?: string[]; device?: PersonalizationContext['device'] }) {
    const locale = opts?.locale ?? 'en';
    let page: Awaited<ReturnType<typeof this.localization.resolvePublished>> | Awaited<
      ReturnType<typeof this.pages.getPublishedBySlug>
    > | null = await this.localization.resolvePublished(slug, locale);
    if (!page) {
      try {
        page = await this.pages.getPublishedBySlug(slug);
      } catch {
        throw new NotFoundException('Page not found');
      }
    }
    if (!page) throw new NotFoundException('Page not found');

    const blocks = this.personalization.filterBlocks(
      ((page as { blocks?: CmsPageBlock[] }).blocks as CmsPageBlock[]) ?? [],
      { segmentSlugs: opts?.segments, device: opts?.device },
    );

    void this.analytics.track({
      entityType: 'page',
      entityId: String((page as { id: string }).id),
      eventType: 'page_view',
      locale,
      path: `/${slug}`,
    });

    return { ...page, blocks };
  }

  createCmsPage(data: Record<string, unknown>, actorId?: string) {
    this.bumpCache('create_cms_page', actorId);
    return this.pages.create(data, actorId);
  }
  updateCmsPage(id: string, data: Record<string, unknown>, actorId?: string) {
    this.bumpCache('update_cms_page', actorId);
    return this.pages.update(id, data, actorId);
  }
  deleteCmsPage(id: string, actorId?: string) {
    this.bumpCache('delete_cms_page', actorId);
    return this.pages.delete(id, actorId);
  }

  async publishCmsPage(id: string, actorId?: string) {
    const page = await this.pages.publish(id, actorId);
    if (page) {
      try {
        await this.cacheInvalidation.onPagePublished(page as never, actorId);
      } catch (err) {
        this.logger.warn(
          `Post-publish side-effects failed for page ${id} (published=${page.isPublished}); page is still published in DB. Error: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
    return page;
  }

  async unpublishCmsPage(id: string, actorId?: string) {
    const page = await this.pages.unpublish(id, actorId);
    if (page) {
      try {
        await this.cacheInvalidation.onPagePublished(
          { ...(page as object), isPublished: false } as never,
          actorId,
        );
      } catch (err) {
        this.logger.warn(
          `Post-unpublish side-effects failed for page ${id}; page is still unpublished in DB. Error: ${err instanceof Error ? err.message : err}`,
        );
      }
    }
    return page;
  }

  submitCmsPageReview(id: string, actorId?: string) { return this.pages.submitReview(id, actorId); }
  listCmsPageVersions(id: string) { return this.pages.listVersions(id); }
  restoreCmsPageVersion(id: string, version: number, actorId?: string) {
    return this.pages.restoreVersion(id, version, actorId);
  }

  async scheduleCmsPage(id: string, scheduledAt: string, actorId?: string) {
    const when = new Date(scheduledAt);
    if (Number.isNaN(when.getTime())) throw new BadRequestException('Invalid scheduledAt');
    // Allow scheduling from draft/approved — snapshot schedule fields then mark scheduled
    const [page] = await this.repo.findPageById(id);
    if (!page) throw new NotFoundException('Page not found');
    const [updated] = await this.repo.updatePage(id, {
      scheduledAt: when,
      status: 'scheduled',
      updatedBy: actorId,
    } as never);
    await this.repo.insertPublishEvent({
      entityType: 'page',
      entityId: id,
      fromStatus: page.status,
      toStatus: 'scheduled',
      actorId: actorId ?? null,
      notes: `Scheduled for ${scheduledAt}`,
    });
    return updated;
  }

  async processScheduledPublishes(actorId?: string) {
    const due = await this.repo.listScheduledPages();
    const results = [];
    for (const page of due) {
      results.push(await this.publishCmsPage(page.id, actorId));
    }
    return { published: results.length, pages: results };
  }

  listComponents() { return this.components.list(); }
  listTemplates(pageType?: string) { return this.templates.list(pageType); }
  createTemplate(data: Record<string, unknown>) { return this.templates.createTemplate(data); }
  createPageFromTemplate(templateId: string, overrides: Record<string, unknown>, actorId?: string) {
    return this.templates.createPageFromTemplate(templateId, overrides as never, actorId);
  }
  listSegmentOptions() { return this.personalization.listSegmentOptions(); }

  // Homepage CMS resolve (14.4)
  async getCmsHomepage(ctx?: PersonalizationContext) {
    const [page] = await this.repo.findHomepagePage();
    if (!page) return null;
    return {
      ...page,
      blocks: this.personalization.filterBlocks((page.blocks as CmsPageBlock[]) ?? [], ctx),
      source: 'cms' as const,
    };
  }

  // AI (14.5)
  generateLandingAi(input: Record<string, unknown>, adminId: string) {
    return this.cmsAi.generateLanding(input as never, adminId);
  }
  generateBlogAi(input: Record<string, unknown>, adminId: string) {
    return this.cmsAi.generateBlogDraft(input as never, adminId);
  }
  generateFaqsAi(input: Record<string, unknown>, adminId: string) {
    return this.cmsAi.generateFaqs(input as never, adminId);
  }

  // Localization (14.5)
  listLocales() { return this.localization.listLocales(); }
  listTranslations(pageId: string) { return this.localization.listTranslations(pageId); }
  upsertTranslation(pageId: string, locale: string, data: Record<string, unknown>) {
    return this.localization.upsertTranslation(pageId, locale, data);
  }
  publishTranslation(pageId: string, locale: string) {
    return this.localization.publishTranslation(pageId, locale);
  }
  aiTranslatePage(pageId: string, locale: string, adminId: string) {
    return this.localization.aiTranslatePage(pageId, locale, adminId);
  }
  buildHreflang(pageId: string) { return this.localization.buildHreflang(pageId); }

  // Preview / analytics / audit (14.6)
  createPreviewToken(pageId: string, opts: Record<string, unknown>, actorId?: string) {
    return this.previewTokens.create(pageId, { ...opts, actorId } as never);
  }
  listPreviewTokens(pageId: string) { return this.previewTokens.list(pageId); }
  resolvePreview(token: string, ctx?: PersonalizationContext) {
    return this.previewTokens.resolve(token, ctx);
  }
  trackContentEvent(data: Record<string, unknown>) {
    return this.analytics.track(data as never);
  }
  contentAnalytics(days?: number) { return this.analytics.dashboard(days); }
  auditLog(opts?: { entityType?: string; entityId?: string; limit?: number }) {
    return this.analytics.auditLog(opts);
  }

  listMenus() { return this.repo.listMenus(); }
  listWidgets() { return this.repo.listWidgets(); }
  listActiveWidgets() { return this.repo.listActiveWidgets(); }

  async getNavigation(location: string) {
    const [menu] = await this.repo.findMenuByLocation(location);
    if (!menu) return { location, items: [] };
    const items = await this.repo.listMenuItems(menu.id);
    return { ...menu, items: items.filter((i) => i.isActive) };
  }

  async createMenu(data: Record<string, unknown>) {
    const [row] = await this.repo.createMenu(data as never);
    this.bumpCache('create_menu');
    return row;
  }

  async getMenu(id: string) {
    const [menu] = await this.repo.findMenuById(id);
    if (!menu) throw new NotFoundException('Menu not found');
    const items = await this.repo.listMenuItems(id);
    return { ...menu, items };
  }

  async updateMenu(id: string, data: Record<string, unknown>) {
    const [row] = await this.repo.updateMenu(id, data as never);
    if (!row) throw new NotFoundException('Menu not found');
    this.bumpCache('update_menu');
    return row;
  }

  async deleteMenu(id: string) {
    const [row] = await this.repo.softDeleteMenu(id);
    if (!row) throw new NotFoundException('Menu not found');
    this.bumpCache('delete_menu');
    return row;
  }

  replaceMenuItems(menuId: string, items: Array<Record<string, unknown>>) {
    this.bumpCache('replace_menu_items');
    return this.repo.replaceMenuItems(menuId, items as never);
  }

  async createWidget(data: Record<string, unknown>) {
    const [row] = await this.repo.createWidget(data as never);
    this.bumpCache('create_widget');
    return row;
  }

  async updateWidget(id: string, data: Record<string, unknown>) {
    const [row] = await this.repo.updateWidget(id, data as never);
    if (!row) throw new NotFoundException('Widget not found');
    this.bumpCache('update_widget');
    return row;
  }

  async deleteWidget(id: string) {
    const [row] = await this.repo.softDeleteWidget(id);
    if (!row) throw new NotFoundException('Widget not found');
    this.bumpCache('delete_widget');
    return row;
  }

  // Blocks / preview (14.2)
  saveBlocks(id: string, blocks: unknown[], actorId?: string) {
    return this.pages.saveBlocks(id, blocks as never, actorId);
  }

  addBlock(id: string, block: Record<string, unknown>, actorId?: string) {
    return this.pages.addBlock(id, block as never, actorId);
  }

  removeBlock(id: string, blockId: string, actorId?: string) {
    return this.pages.removeBlock(id, blockId, actorId);
  }

  previewPage(id: string) {
    return this.pages.getPreview(id);
  }

  // FAQs (14.3)
  listAllFaqs(q?: string) { return this.repo.listAllFaqs(q); }
  async createFaqAdmin(data: Record<string, unknown>) {
    const [row] = await this.repo.createFaq(data as never);
    this.bumpCache('create_faq');
    return row;
  }
  async updateFaqAdmin(id: string, data: Record<string, unknown>) {
    const [row] = await this.repo.updateFaq(id, data as never);
    if (!row) throw new NotFoundException('FAQ not found');
    this.bumpCache('update_faq');
    return row;
  }
  async deleteFaqAdmin(id: string) {
    const [row] = await this.repo.softDeleteFaq(id);
    if (!row) throw new NotFoundException('FAQ not found');
    this.bumpCache('delete_faq');
    return row;
  }

  // Policies (14.3)
  listPolicies(opts?: { q?: string; type?: string }) { return this.repo.listPolicies(opts); }
  listPublicPolicies() { return this.repo.listActivePolicies(); }
  async getPublishedPolicy(slug: string) {
    const [row] = await this.repo.findPolicyBySlug(slug);
    if (!row) throw new NotFoundException('Policy not found');
    void this.analytics.track({
      entityType: 'policy',
      entityId: String(row.id),
      eventType: 'policy_view',
      path: `/policies/${slug}`,
    });
    return row;
  }
  async getPolicy(id: string) {
    const [row] = await this.repo.findPolicyById(id);
    if (!row) throw new NotFoundException('Policy not found');
    return row;
  }
  async createPolicy(data: Record<string, unknown>) {
    const isTaken = async (candidate: string) => {
      const [existing] = await this.repo.findPolicyBySlugAny(candidate);
      return Boolean(existing);
    };
    // Explicit slug = the author's call, so a clash is a 409 they must resolve.
    // Derived slug = ours to disambiguate. Either way the unique index is the
    // real guarantee, so the insert is wrapped to turn 23505 into a 409 instead
    // of the raw 500 this used to produce.
    let slug: string;
    if (data.slug) {
      slug = normalizeSlug(String(data.slug));
      if (await isTaken(slug)) {
        throw new ConflictException('That URL slug is already in use. Choose a different one.');
      }
    } else {
      slug = await allocateSlug(String(data.title ?? ''), isTaken, { fallback: 'policy' });
    }

    const [row] = await withSlugConflict(() =>
      this.repo.createPolicy({ ...data, slug } as never),
    );
    this.bumpCache('create_policy');
    if (row?.isActive) await this.cacheInvalidation.onPolicyChanged(row as never);
    return row;
  }
  async updatePolicy(id: string, data: Record<string, unknown>) {
    const [current] = await this.repo.findPolicyById(id);
    if (!current) throw new NotFoundException('Policy not found');

    const patch: Record<string, unknown> = { ...data };
    if (data.slug !== undefined && data.slug !== null) {
      const nextSlug = normalizeSlug(String(data.slug));
      if (nextSlug !== current.slug) {
        const [clash] = await this.repo.findPolicyBySlugAny(nextSlug);
        if (clash && clash.id !== id) {
          throw new ConflictException('That URL slug is already in use. Choose a different one.');
        }
      }
      patch.slug = nextSlug;
    }

    const [row] = await withSlugConflict(() => this.repo.updatePolicy(id, patch as never));
    if (!row) throw new NotFoundException('Policy not found');
    this.bumpCache('update_policy');
    await this.cacheInvalidation.onPolicyChanged(row as never);
    return row;
  }

  /**
   * Publish / unpublish a policy.
   *
   * These endpoints did not exist. The admin's "Publish" button could only flip
   * a local form flag and hope the operator also pressed Save, which is why
   * publishing a policy appeared to do nothing. Both calls are idempotent — a
   * repeat publish keeps the original effective date — and each writes its
   * audit event in the same transaction as the flag.
   */
  async setPolicyPublished(id: string, isActive: boolean, actorId?: string) {
    const [current] = await this.repo.findPolicyById(id);
    if (!current) throw new NotFoundException('Policy not found');

    if (isActive && !String(current.content ?? '').trim()) {
      throw new BadRequestException('Add content before publishing this policy.');
    }

    const row = await this.repo.setPolicyPublishedAtomic(id, isActive, {
      actorId,
      // Preserve the original effective date across repeat publishes.
      effectiveAt: current.isActive && current.effectiveAt ? current.effectiveAt : new Date(),
    });
    if (!row) throw new NotFoundException('Policy not found');

    this.bumpCache(isActive ? 'publish_policy' : 'unpublish_policy');
    await this.cacheInvalidation.onPolicyChanged(row as never);
    return row;
  }
  async deletePolicy(id: string) {
    const [row] = await this.repo.softDeletePolicy(id);
    if (!row) throw new NotFoundException('Policy not found');
    this.bumpCache('delete_policy');
    await this.cacheInvalidation.onPolicyChanged({ ...row, isActive: false } as never);
    return row;
  }

  // Blogs detail for admin
  async getBlogById(id: string) {
    this.assertBlogId(id);
    const [b] = await this.repo.findBlogById(id);
    if (!b) throw new NotFoundException('Blog not found');
    return b;
  }

  async getSiteChrome(): Promise<SiteChromeConfig> {
    const raw = await this.settings.getSettingValue(SITE_CHROME_SETTING_KEY);
    if (!raw) return { ...DEFAULT_SITE_CHROME };
    try {
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return normalizeSiteChromeContact(
        siteChromeSchema.parse({
          ...DEFAULT_SITE_CHROME,
          ...parsed,
          columns: parsed.columns?.length ? parsed.columns : DEFAULT_SITE_CHROME.columns,
          brands: parsed.brands?.length ? parsed.brands : DEFAULT_SITE_CHROME.brands,
          payments: parsed.payments?.length ? parsed.payments : DEFAULT_SITE_CHROME.payments,
          social: parsed.social?.length ? parsed.social : DEFAULT_SITE_CHROME.social,
          newsletterBenefits: parsed.newsletterBenefits?.length
            ? parsed.newsletterBenefits
            : DEFAULT_SITE_CHROME.newsletterBenefits,
        }),
      );
    } catch {
      return { ...DEFAULT_SITE_CHROME };
    }
  }

  async upsertSiteChrome(body: unknown): Promise<SiteChromeConfig> {
    const parsed = siteChromeSchema.parse({
      ...DEFAULT_SITE_CHROME,
      ...(typeof body === 'object' && body ? body : {}),
    });
    await this.settings.upsertSetting({
      key: SITE_CHROME_SETTING_KEY,
      value: JSON.stringify(parsed),
      type: 'json',
      description: 'Footer & site chrome (CTA, newsletter, columns, brands, payments, social, contact)',
      isPublic: true,
    });
    this.bumpCache('upsert_site_chrome');
    return parsed;
  }

  subscribeNewsletter(email: string) {
    return this.repo.subscribeNewsletter(email);
  }
}
