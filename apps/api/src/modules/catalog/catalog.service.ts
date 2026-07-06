import { Injectable, NotFoundException } from '@nestjs/common';
import { slugify } from '@repo/utils';
import { CatalogRepository } from './catalog.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL, QUEUE_NAMES } from '../../common/constants';
import { QueueService } from '../../queue/queue.module';

@Injectable()
export class CatalogService {
  constructor(private readonly repo: CatalogRepository, private readonly redis: RedisService, private readonly queue: QueueService) {}

  listCategories() { return this.repo.listCategories(); }
  async createCategory(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.name as string);
    const [c] = await this.repo.createCategory({ ...data, slug } as never);
    await this.redis.del('catalog:categories');
    return c;
  }
  async updateCategory(id: string, data: Record<string, unknown>) {
    const [c] = await this.repo.updateCategory(id, data as never);
    if (!c) throw new NotFoundException('Category not found');
    await this.redis.del('catalog:categories');
    return c;
  }
  async deleteCategory(id: string) { await this.repo.softDeleteCategory(id); return { message: 'Deleted' }; }

  listBrands() { return this.repo.listBrands(); }
  async createBrand(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.name as string);
    return (await this.repo.createBrand({ ...data, slug } as never))[0];
  }
  async updateBrand(id: string, data: Record<string, unknown>) {
    const [b] = await this.repo.updateBrand(id, data as never);
    if (!b) throw new NotFoundException('Brand not found');
    return b;
  }
  async deleteBrand(id: string) { await this.repo.softDeleteBrand(id); return { message: 'Deleted' }; }

  async listProducts(query: { category?: string; brand?: string; minPrice?: number; maxPrice?: number; q?: string; sort?: string; page?: number; limit?: number }) {
    const limit = query.limit ?? 20;
    const page = query.page ?? 1;
    const offset = (page - 1) * limit;
    let categoryId: string | undefined;
    let brandId: string | undefined;
    if (query.category) { const [c] = await this.repo.findCategoryBySlug(query.category); categoryId = c?.id; }
    if (query.brand) {
      const brands = await this.repo.listBrands();
      brandId = brands.find((x) => x.slug === query.brand)?.id;
    }
    const items = await this.repo.listProducts({ categoryId, brandId, minPrice: query.minPrice, maxPrice: query.maxPrice, q: query.q, sort: query.sort, limit, offset });
    const countResult = await this.repo.countProducts({ categoryId, brandId, q: query.q });
    const count = countResult[0]?.count ?? 0;
    return { data: items, meta: { page, limit, total: Number(count) } };
  }

  async getProduct(slugOrId: string) {
    let [product] = await this.repo.findProductBySlug(slugOrId);
    if (!product) [product] = await this.repo.findProduct(slugOrId);
    if (!product) throw new NotFoundException('Product not found');
    await this.repo.incrementViewCount(product.id);
    const variants = await this.repo.getVariants(product.id);
    const images = await this.repo.getImages(product.id);
    return { ...product, variants, images };
  }

  async createProduct(data: Record<string, unknown>) {
    const slug = (data.slug as string) || slugify(data.name as string);
    const [p] = await this.repo.createProduct({ ...data, slug } as never);
    await this.queue.addJob(QUEUE_NAMES.SEARCH_SYNC, 'product', { productId: p!.id, action: 'upsert' });
    return p;
  }
  async updateProduct(id: string, data: Record<string, unknown>) {
    const [p] = await this.repo.updateProduct(id, data as never);
    if (!p) throw new NotFoundException('Product not found');
    await this.queue.addJob(QUEUE_NAMES.SEARCH_SYNC, 'product', { productId: id, action: 'upsert' });
    return p;
  }
  async deleteProduct(id: string) {
    await this.repo.softDeleteProduct(id);
    await this.queue.addJob(QUEUE_NAMES.SEARCH_SYNC, 'product', { productId: id, action: 'delete' });
    return { message: 'Deleted' };
  }
}
