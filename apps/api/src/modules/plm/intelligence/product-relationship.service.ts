import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { ProductRelationItem, ProductRelationType, ProductRelationshipRule, RelationshipStrategy } from '@repo/types';
import { ProductRelationshipRepository } from './product-relationship.repository';
import { RecommendationsRepository } from '../../recommendations/recommendations.repository';
import { AuditService } from '../../audit/audit.service';
import type { GovernanceContext } from '../governance/governance.types';

@Injectable()
export class ProductRelationshipService {
  constructor(
    private readonly repo: ProductRelationshipRepository,
    private readonly recommendations: RecommendationsRepository,
    private readonly audit: AuditService,
  ) {}

  async list(productId: string, type?: string): Promise<ProductRelationItem[]> {
    const rows = await this.repo.listRelations(productId, type);
    return rows.map((r) => ({
      id: r.id,
      productId: r.productId,
      relatedProductId: r.relatedProductId,
      relatedProductName: r.relatedName,
      relatedProductSlug: r.relatedSlug,
      relatedImageUrl: null,
      type: r.type as ProductRelationType,
      source: r.source as 'manual' | 'auto',
      priority: r.priority,
      sortOrder: r.sortOrder,
      isActive: r.isActive,
      notes: r.notes,
    }));
  }

  async create(
    productId: string,
    data: { relatedProductId: string; type: ProductRelationType; priority?: number; sortOrder?: number; notes?: string },
    ctx?: GovernanceContext,
  ) {
    if (productId === data.relatedProductId) throw new BadRequestException('Cannot relate product to itself');
    const [rel] = await this.repo.createRelation({
      productId,
      relatedProductId: data.relatedProductId,
      type: data.type,
      source: 'manual',
      priority: data.priority ?? 100,
      sortOrder: data.sortOrder ?? 0,
      isActive: true,
      notes: data.notes ?? null,
    });
    if (ctx) {
      await this.audit.log({
        adminUserId: ctx.adminUserId,
        action: 'relationship_created',
        entityType: 'product',
        entityId: productId,
        newValues: rel,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        module: 'plm',
      } as never);
    }
    return rel;
  }

  async update(id: string, data: { priority?: number; sortOrder?: number; isActive?: boolean; notes?: string }, ctx?: GovernanceContext) {
    const [rel] = await this.repo.updateRelation(id, data);
    if (!rel) throw new NotFoundException('Relationship not found');
    if (ctx) {
      await this.audit.log({
        adminUserId: ctx.adminUserId,
        action: 'relationship_updated',
        entityType: 'product',
        entityId: rel.productId,
        newValues: rel,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        module: 'plm',
      } as never);
    }
    return rel;
  }

  async remove(id: string, ctx?: GovernanceContext) {
    const all = await this.repo.listRelationsById(id);
    const rel = all[0];
    await this.repo.deleteRelation(id);
    if (ctx && rel) {
      await this.audit.log({
        adminUserId: ctx.adminUserId,
        action: 'relationship_deleted',
        entityType: 'product',
        entityId: rel.productId,
        oldValues: rel,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        module: 'plm',
      } as never);
    }
    return { ok: true };
  }

  async listRules(): Promise<ProductRelationshipRule[]> {
    const rows = await this.repo.listRules();
    return rows.map((r) => ({
      id: r.id,
      relationType: r.relationType as ProductRelationType,
      strategy: r.strategy as RelationshipStrategy,
      priority: r.priority,
      maxResults: r.maxResults,
      isActive: r.isActive,
      config: (r.config ?? {}) as Record<string, unknown>,
    }));
  }

  async upsertRule(data: {
    id?: string;
    relationType: ProductRelationType;
    strategy: RelationshipStrategy;
    priority?: number;
    maxResults?: number;
    isActive?: boolean;
    config?: Record<string, unknown>;
  }) {
    const [rule] = await this.repo.upsertRule({
      id: data.id,
      relationType: data.relationType,
      strategy: data.strategy,
      priority: data.priority ?? 0,
      maxResults: data.maxResults ?? 8,
      isActive: data.isActive ?? true,
      config: data.config ?? {},
    });
    return rule;
  }

  async deleteRule(id: string) {
    await this.repo.deleteRule(id);
    return { ok: true };
  }

  async regenerateForProduct(productId: string) {
    const rules = (await this.repo.listRules()).filter((r) => r.isActive);
    const [product] = await this.recommendations.findProduct(productId);
    if (!product) throw new NotFoundException('Product not found');

    await this.repo.deleteAutoRelations(productId);

    for (const rule of rules) {
      const ids = await this.resolveByStrategy(rule.strategy as RelationshipStrategy, product, rule.maxResults, rule.config as Record<string, unknown>);
      let sort = 0;
      for (const relatedId of ids) {
        if (relatedId === productId) continue;
        await this.repo.createRelation({
          productId,
          relatedProductId: relatedId,
          type: rule.relationType,
          source: 'auto',
          priority: rule.priority,
          sortOrder: sort++,
          isActive: true,
        });
      }
    }
    return { ok: true, rulesApplied: rules.length };
  }

  async regenerateAll() {
    const products = await this.repo.listActiveProducts(5000);
    for (const p of products) {
      await this.regenerateForProduct(p.id);
    }
    return { processed: products.length };
  }

  async resolve(productId: string, relationType: ProductRelationType, limit = 8): Promise<string[]> {
    const manual = await this.repo.listRelations(productId, relationType);
    const activeManual = manual.filter((m) => m.isActive).sort((a, b) => b.priority - a.priority || a.sortOrder - b.sortOrder);
    if (activeManual.length >= limit) {
      return activeManual.slice(0, limit).map((m) => m.relatedProductId);
    }
    const ids = activeManual.map((m) => m.relatedProductId);
    const [product] = await this.recommendations.findProduct(productId);
    if (!product) return ids;
    const auto = await this.resolveByStrategy(this.mapTypeToStrategy(relationType), product, limit - ids.length, {});
    for (const id of auto) {
      if (!ids.includes(id)) ids.push(id);
    }
    return ids.slice(0, limit);
  }

  private mapTypeToStrategy(type: ProductRelationType): RelationshipStrategy {
    const map: Partial<Record<ProductRelationType, RelationshipStrategy>> = {
      same_category: 'category',
      similar: 'category',
      same_brand: 'brand',
      same_collection: 'collection',
      same_age_group: 'age_group',
      same_price_range: 'price',
      also_bought: 'co_purchase',
      frequently_bought_together: 'co_purchase',
      premium_alternative: 'price',
      budget_alternative: 'price',
    };
    return map[type] ?? 'popularity';
  }

  private async resolveByStrategy(
    strategy: RelationshipStrategy,
    product: { id: string; categoryId: string | null; brandId: string | null; basePrice: string; ageMin: number | null; ageMax: number | null },
    limit: number,
    config: Record<string, unknown>,
  ): Promise<string[]> {
    switch (strategy) {
      case 'category':
        return (await this.recommendations.similarCategory(product.id, product.categoryId, limit)).map((r) => r.id);
      case 'brand':
        return (await this.recommendations.sameBrand(product.brandId, product.id, limit)).map((r) => r.id);
      case 'collection':
        return (await this.recommendations.sameCollection(product.id, limit)).map((r) => r.id);
      case 'age_group':
        return (await this.recommendations.sameAge(product.ageMin, product.ageMax, product.id, limit)).map((r) => r.id);
      case 'price': {
        const band = Number(config.priceBandPercent ?? 20) / 100;
        const price = parseFloat(product.basePrice);
        const min = price * (1 - band);
        const max = price * (1 + band);
        if (config.direction === 'premium') {
          return (await this.recommendations.priceRange(String(max), product.id, limit)).map((r) => r.id);
        }
        if (config.direction === 'budget') {
          return (await this.recommendations.priceRange(String(min), product.id, limit)).map((r) => r.id);
        }
        return (await this.recommendations.priceRange(product.basePrice, product.id, limit)).map((r) => r.id);
      }
      case 'sales':
        return (await this.recommendations.bestSellers(limit)).map((r) => r.productId);
      case 'popularity':
        return (await this.recommendations.trending(limit)).map((r) => r.productId);
      case 'co_purchase': {
        const cached = await this.recommendations.coPurchases(product.id, limit);
        if (cached.length) return cached.map((c) => c.productId);
        return (await this.recommendations.liveCoPurchase(product.id, limit)).map((c) => c.productId);
      }
      default:
        return (await this.recommendations.trending(limit)).map((r) => r.productId);
    }
  }
}
