import { Injectable, NotFoundException } from '@nestjs/common';
import type { DiscoveryDimensionDetail, DiscoveryDimensionNavItem, DiscoveryNavTree } from '@repo/types';
import { CatalogRepository } from '../catalog/catalog.repository';
import { CatalogService } from '../catalog/catalog.service';
import { DiscoveryRepository } from './discovery.repository';
import { RedisService } from '../../redis/redis.module';

const LEGACY_AGE_SLUGS: Record<string, { ageMin: number; ageMax: number }> = {
  '0-12-months': { ageMin: 0, ageMax: 12 },
  '1-3-years': { ageMin: 12, ageMax: 36 },
  '3-5-years': { ageMin: 36, ageMax: 60 },
  '5-8-years': { ageMin: 60, ageMax: 96 },
  '8-12-years': { ageMin: 96, ageMax: 144 },
  '13-18-years': { ageMin: 156, ageMax: 216 },
  adults: { ageMin: 216, ageMax: 999 },
  '0-2': { ageMin: 0, ageMax: 24 },
  '3-5': { ageMin: 36, ageMax: 60 },
  '6-8': { ageMin: 72, ageMax: 96 },
  '9-12': { ageMin: 108, ageMax: 144 },
  teen: { ageMin: 156, ageMax: 216 },
  adult: { ageMin: 216, ageMax: 999 },
};

function mapNavItem(row: {
  id: string;
  type: string;
  slug: string;
  name: string;
  icon: string | null;
  imageUrl: string | null;
  metadata: Record<string, unknown> | null;
}) {
  const emoji = (row.metadata?.emoji as string) ?? undefined;
  return {
    id: row.id,
    type: row.type as DiscoveryDimensionNavItem['type'],
    slug: row.slug,
    name: row.name,
    icon: row.icon,
    imageUrl: row.imageUrl,
    emoji,
  };
}

function mapDimension(row: {
  id: string;
  type: string;
  slug: string;
  name: string;
  description: string | null;
  heroTitle: string | null;
  heroSubtitle: string | null;
  heroImageUrl: string | null;
  buyingGuide: string | null;
  faq: unknown;
  seoTitle: string | null;
  seoDescription: string | null;
  canonicalPath: string | null;
  metadata: unknown;
}): DiscoveryDimensionDetail {
  return {
    id: row.id,
    type: row.type as DiscoveryDimensionDetail['type'],
    slug: row.slug,
    name: row.name,
    description: row.description,
    heroTitle: row.heroTitle,
    heroSubtitle: row.heroSubtitle,
    heroImageUrl: row.heroImageUrl,
    buyingGuide: row.buyingGuide,
    faq: (row.faq as DiscoveryDimensionDetail['faq']) ?? [],
    seoTitle: row.seoTitle,
    seoDescription: row.seoDescription,
    canonicalPath: row.canonicalPath,
    metadata: row.metadata as Record<string, unknown> | null,
  };
}

@Injectable()
export class DiscoveryService {
  constructor(
    private readonly repo: DiscoveryRepository,
    private readonly catalogRepo: CatalogRepository,
    private readonly catalog: CatalogService,
    private readonly redis: RedisService,
  ) {}

  async getNavTree(type?: string) {
    const cacheKey = type ? `discovery:nav:${type}` : 'discovery:nav';
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached) as DiscoveryNavTree | ReturnType<typeof mapNavItem>[];

    const rows = await this.repo.listByType(type);
    if (type) {
      const items = rows.map(mapNavItem);
      await this.redis.set(cacheKey, JSON.stringify(items), 60);
      return items;
    }

    const tree: DiscoveryNavTree = {
      age: [],
      interest: [],
      occasion: [],
      budget: [],
      trending: [],
    };
    for (const row of rows) {
      const key = row.type as keyof DiscoveryNavTree;
      if (key in tree) tree[key].push(mapNavItem(row));
    }
    await this.redis.set(cacheKey, JSON.stringify(tree), 60);
    return tree;
  }

  listByType(type: string) {
    return this.repo.listByType(type).then((rows) => rows.map(mapNavItem));
  }

  async getLanding(type: string, slug: string, page = 1, limit = 20) {
    const cacheKey = `discovery:${type}:${slug}:${page}:${limit}:landing`;
    const cached = await this.redis.get(cacheKey);
    if (cached) return JSON.parse(cached);

    const [row] = await this.repo.findByTypeAndSlug(type, slug);
    if (!row) throw new NotFoundException('Discovery dimension not found');

    const dimension = mapDimension(row);
    const result = await this.getProducts(type, slug, { page, limit });

    const relatedRows = await this.repo.listRelatedDimensions(type, slug, 4);
    const relatedDimensions = relatedRows.map(mapNavItem);

    const trendingRows = await this.catalogRepo.listProducts({ limit: 8, offset: 0, sort: 'popular' });
    const trendingProducts = await this.catalogRepo.mapToCardViews(trendingRows);

    const payload = {
      dimension,
      products: result.data,
      meta: result.meta,
      relatedDimensions,
      trendingProducts,
    };
    await this.redis.set(cacheKey, JSON.stringify(payload), 60);
    return payload;
  }

  async getProducts(
    type: string,
    slug: string,
    query: {
      page?: number;
      limit?: number;
      sort?: string;
      brand?: string;
      minPrice?: number;
      maxPrice?: number;
    },
  ) {
    const [row] = await this.repo.findByTypeAndSlug(type, slug);
    if (!row) throw new NotFoundException('Discovery dimension not found');

    const dimension = mapDimension(row);
    const limit = query.limit ?? 24;
    const page = query.page ?? 1;

    let minPrice = query.minPrice;
    let maxPrice = query.maxPrice;
    if (type === 'budget') {
      minPrice = minPrice ?? (dimension.metadata?.['priceMin'] as number) ?? 0;
      maxPrice = maxPrice ?? (dimension.metadata?.['priceMax'] as number) ?? 999999;
    }

    if (type === 'age') {
      return this.catalog.listProducts({
        age: slug,
        brand: query.brand,
        minPrice,
        maxPrice,
        sort: query.sort,
        page,
        limit,
      });
    }

    if (type === 'budget') {
      return this.catalog.listProducts({
        brand: query.brand,
        minPrice,
        maxPrice,
        sort: query.sort,
        page,
        limit,
      });
    }

    return this.catalog.listProducts({
      dimension: `${type}:${slug}`,
      brand: query.brand,
      minPrice,
      maxPrice,
      sort: query.sort,
      page,
      limit,
    });
  }

  async findExploreCanonical(categorySlug: string) {
    const [match] = await this.repo.findExploreCanonicalForCategory(categorySlug);
    if (match?.canonicalPath) return match.canonicalPath;
    if (match) return `/explore/${match.type}/${match.slug}`;
    return null;
  }

  async resolveAgeBand(ageSlug: string) {
    const [dim] = await this.repo.findByTypeAndSlug('age', ageSlug);
    if (dim?.metadata && typeof dim.metadata === 'object') {
      const meta = dim.metadata as Record<string, unknown>;
      if (meta['ageMin'] != null && meta['ageMax'] != null) {
        return { ageMin: meta['ageMin'] as number, ageMax: meta['ageMax'] as number };
      }
    }
    return LEGACY_AGE_SLUGS[ageSlug] ?? null;
  }

  async resolveDimensionFilter(dimension: string) {
    const [type, slug] = dimension.split(':');
    if (!type || !slug) return null;
    const links = await this.repo.listProductIdsByDimensionSlug(type, slug);
    return links.map((l) => l.productId);
  }

  async listDimensionsAdmin(type?: string) {
    return this.repo.listByType(type);
  }

  async createDimension(data: Record<string, unknown>) {
    const [row] = await this.repo.createDimension(data as never);
    await this.redis.del('discovery:nav');
    return row;
  }

  async updateDimension(id: string, data: Record<string, unknown>) {
    const [row] = await this.repo.updateDimension(id, data as never);
    if (!row) throw new NotFoundException('Dimension not found');
    await this.redis.del('discovery:nav');
    return row;
  }

  async setDimensionProducts(id: string, items: Array<{ productId: string; sortOrder: number }>) {
    await this.repo.setDimensionProducts(id, items);
    await this.invalidateDiscoveryCaches();
    for (const item of items) this.catalog.notifyProductUpdated(item.productId, 'discovery_dimension');
    return { message: 'Updated' };
  }

  async getProductMemberships(productId: string) {
    const rows = await this.repo.listDimensionIdsByProduct(productId);
    return { dimensionIds: rows.map((r) => r.dimensionId) };
  }

  async setProductMemberships(productId: string, dimensionIds: string[]) {
    await this.catalog.requireProductRow(productId);
    const unique = [...new Set(dimensionIds.filter((id) => typeof id === 'string' && id))];
    const result = await this.repo.setProductMembershipsAtomic(productId, unique);
    if (result.added || result.removed) {
      // Listings, explore landings and the search index all derive from this.
      this.catalog.notifyProductUpdated(productId, 'discovery_membership');
      await this.invalidateDiscoveryCaches();
    }
    return { message: 'Updated', added: result.added, removed: result.removed, age: result.age };
  }

  /** Nav tree + every cached explore landing (discovery:{type}:{slug}:… keys). */
  private async invalidateDiscoveryCaches() {
    try {
      const keys = await this.redis.scanKeys('discovery:*');
      await Promise.all(keys.map((k) => this.redis.del(k)));
    } catch {
      await this.redis.del('discovery:nav').catch(() => undefined);
    }
  }
}
