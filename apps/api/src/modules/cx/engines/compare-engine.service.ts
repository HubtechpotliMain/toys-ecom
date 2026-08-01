import { BadRequestException, Injectable } from '@nestjs/common';
import { randomBytes } from 'crypto';
import type { SearchView } from '@repo/types';
import { CatalogRepository } from '../../catalog/catalog.repository';
import { CxRepository } from '../cx.repository';
import { CX_COMPARE_MAX_ITEMS } from '../cx.constants';
import { CxEventPublisher } from '../events/cx-event.publisher';

@Injectable()
export class CompareEngineService {
  constructor(
    private readonly repo: CxRepository,
    private readonly catalog: CatalogRepository,
    private readonly events: CxEventPublisher,
  ) {}

  private async ensureSession(userId?: string, guestId?: string) {
    const [existing] = await this.repo.findCompareSession({ userId, guestId });
    if (existing) return existing;
    const [created] = await this.repo.createCompareSession({
      userId,
      guestId,
      shareToken: randomBytes(16).toString('hex'),
    });
    return created!;
  }

  async list(userId?: string, guestId?: string) {
    const session = await this.ensureSession(userId, guestId);
    const items = await this.repo.listCompareItems(session.id);
    const productIds = items.map((i) => i.productId);
    if (!productIds.length) {
      return { sessionId: session.id, shareToken: session.shareToken, products: [], differences: [] };
    }
    const rows = await this.catalog.listProducts({ productIds, limit: productIds.length, offset: 0 });
    const products = await this.catalog.mapToSearchViews(rows);
    const order = new Map(productIds.map((id, i) => [id, i]));
    products.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));

    return {
      sessionId: session.id,
      shareToken: session.shareToken,
      products,
      differences: this.highlightDifferences(products),
    };
  }

  async add(productId: string, userId?: string, guestId?: string) {
    const session = await this.ensureSession(userId, guestId);
    const items = await this.repo.listCompareItems(session.id);
    if (items.length >= CX_COMPARE_MAX_ITEMS) {
      throw new BadRequestException(`Compare supports up to ${CX_COMPARE_MAX_ITEMS} products`);
    }
    if (items.some((i) => i.productId === productId)) {
      return this.list(userId, guestId);
    }
    await this.repo.addCompareItem(session.id, productId, items.length);
    await this.repo.touchCompareSession(session.id);
    this.events.emit({
      eventType: 'compare.updated',
      userId,
      guestId,
      payload: { productId, action: 'add' },
    });
    return this.list(userId, guestId);
  }

  async remove(productId: string, userId?: string, guestId?: string) {
    const session = await this.ensureSession(userId, guestId);
    await this.repo.removeCompareItem(session.id, productId);
    await this.repo.touchCompareSession(session.id);
    this.events.emit({
      eventType: 'compare.updated',
      userId,
      guestId,
      payload: { productId, action: 'remove' },
    });
    return this.list(userId, guestId);
  }

  async clear(userId?: string, guestId?: string) {
    const session = await this.ensureSession(userId, guestId);
    await this.repo.clearCompareItems(session.id);
    return { sessionId: session.id, products: [], differences: [] };
  }

  async exportComparison(userId?: string, guestId?: string) {
    const data = await this.list(userId, guestId);
    return {
      exportedAt: new Date().toISOString(),
      products: data.products.map((p) => ({
        id: p.id,
        name: p.name,
        slug: p.slug,
        price: p.pricing.sellingPrice,
        brand: p.brand?.name ?? null,
        featured: p.flags.featured || p.flags.bestSeller,
      })),
      differences: data.differences,
    };
  }

  private highlightDifferences(products: SearchView[]) {
    if (products.length < 2) return [];
    const fields = ['sellingPrice', 'brandName', 'compareAtPrice', 'featured'] as const;
    const diffs: Array<{ field: string; values: unknown[] }> = [];
    for (const field of fields) {
      const values = products.map((p) => {
        if (field === 'sellingPrice') return p.pricing.sellingPrice;
        if (field === 'compareAtPrice') return p.pricing.compareAtPrice;
        if (field === 'brandName') return p.brand?.name ?? null;
        return p.flags.featured || p.flags.bestSeller;
      });
      const unique = new Set(values.map((v) => JSON.stringify(v)));
      if (unique.size > 1) diffs.push({ field, values });
    }
    return diffs;
  }
}
