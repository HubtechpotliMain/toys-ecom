import { Injectable, NotFoundException } from '@nestjs/common';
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

  async getHomepageData() {
    const [banners, hero, sections] = await this.getHomepage();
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
    };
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
  createHero(d: Record<string, unknown>) { return this.repo.createHero(d as never); }
  createFaq(d: Record<string, unknown>) { return this.repo.createFaq(d as never); }
  submitContact(d: Record<string, unknown>) { return this.repo.createContact(d as never); }
  listContacts() { return this.repo.listContacts(); }
}
