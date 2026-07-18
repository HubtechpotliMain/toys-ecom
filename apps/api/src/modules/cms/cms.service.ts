import { Injectable, NotFoundException } from '@nestjs/common';
import {
  DEFAULT_SHOP_BY_CATEGORY_CONFIG,
  replaceShopByCategorySchema,
  shopByCategoryConfigSchema,
  type ShopByCategoryConfig,
  type ShopByCategoryPayload,
} from '@repo/types';
import { slugify } from '@repo/utils';
import { CatalogService } from '../catalog/catalog.service';
import { ReviewsService } from '../reviews/reviews.service';
import { CmsRepository } from './cms.repository';

const DEFAULT_ANNOUNCEMENTS = [
  'Free shipping on orders above ₹999',
  'Cash on Delivery available',
  'Easy 7-day returns',
  'Same day dispatch on select items',
];

const SHOP_BY_CATEGORY_TYPE = 'shop_by_category';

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

@Injectable()
export class CmsService {
  constructor(
    private readonly repo: CmsRepository,
    private readonly catalog: CatalogService,
    private readonly reviews: ReviewsService,
  ) {}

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

  async getHomepageData() {
    const [banners, hero, sections] = await Promise.all([
      this.repo.listBanners(),
      this.repo.listHero(),
      this.repo.listHomepage(),
    ]);

    // Isolated so CMS/mapping failures never blank the whole homepage
    const shopByCategory = await this.getShopByCategory();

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
      this.catalog.listBrands(),
      this.catalog.listCollections(6),
      this.catalog.getFeaturedProducts(12),
      this.catalog.getBestSellers(12),
      this.catalog.getNewArrivals(12),
      this.catalog.getTrendingProducts(12),
      this.reviews.listFeatured(6),
    ]);

    const announcements =
      banners.length > 0
        ? banners.map((b) => b.title)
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
    };
  }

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
    return this.getAdminShopByCategory();
  }

  listBlogs() { return this.repo.listBlogs(); }
  async getBlog(slug: string) {
    const [b] = await this.repo.findBlog(slug);
    if (!b) throw new NotFoundException('Blog not found');
    return b;
  }
  async createBlog(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.title as string);
    const [b] = await this.repo.createBlog({ ...data, slug, publishedAt: data.isPublished ? new Date() : null } as never);
    return b;
  }
  async updateBlog(id: string, data: Record<string, unknown>) {
    const [b] = await this.repo.updateBlog(id, { ...data, publishedAt: data.isPublished ? new Date() : undefined } as never);
    if (!b) throw new NotFoundException('Blog not found');
    return b;
  }

  listFaqs() { return this.repo.listFaqs(); }
  createBanner(d: Record<string, unknown>) { return this.repo.createBanner(d as never); }
  updateBanner(id: string, d: Record<string, unknown>) { return this.repo.updateBanner(id, d as never); }
  async deleteBanner(id: string) {
    const [b] = await this.repo.softDeleteBanner(id);
    if (!b) throw new NotFoundException('Banner not found');
    return b;
  }
  listAllBanners(q?: string) { return this.repo.listAllBanners(q); }
  listAllBlogs(q?: string) { return this.repo.listAllBlogs(q); }
  async deleteBlog(id: string) {
    const [b] = await this.repo.softDeleteBlog(id);
    if (!b) throw new NotFoundException('Blog not found');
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
    return this.getAdminHomepage();
  }
  createHero(d: Record<string, unknown>) { return this.repo.createHero(d as never); }
  createFaq(d: Record<string, unknown>) { return this.repo.createFaq(d as never); }
  submitContact(d: Record<string, unknown>) { return this.repo.createContact(d as never); }
  listContacts() { return this.repo.listContacts(); }
}
