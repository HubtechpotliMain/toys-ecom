import { Injectable, NotFoundException } from '@nestjs/common';
import { parseMoney, roundMoney, formatCurrency } from '@repo/utils';
import { CouponEngineService } from '../marketing/engines/coupon-engine.service';
import type { CartLineItem } from '../marketing/marketing.constants';
import { PricingRepository } from './pricing.repository';

@Injectable()
export class PricingService {
  constructor(
    private readonly repo: PricingRepository,
    private readonly couponEngine: CouponEngineService,
  ) {}

  calculateDiscount(coupon: { type: string; value: string; maxDiscount?: string | null }, subtotal: number) {
    const value = parseMoney(coupon.value);
    let discount = coupon.type === 'percentage' ? roundMoney(subtotal * value / 100) : value;
    if (coupon.maxDiscount) discount = Math.min(discount, parseMoney(coupon.maxDiscount));
    return Math.min(discount, subtotal);
  }

  async validateCoupon(code: string, subtotal: number, userId?: string, lineItems: CartLineItem[] = []) {
    const result = await this.couponEngine.validateSimple(code, subtotal, userId, lineItems);
    return { code: result.code, discount: result.discount, type: result.type };
  }

  async applyCoupon(code: string, subtotal: number, userId: string, lineItems: CartLineItem[] = []) {
    const result = await this.couponEngine.validateSimple(code, subtotal, userId, lineItems);
    return { code: result.code, discount: result.discount, type: result.type, couponId: result.couponId };
  }

  async getEffectiveVariantPrices(variantIds: string[], at = new Date()) {
    const rows = await this.repo.listActiveScheduledVariantPrices(variantIds, at);
    const byVariant = new Map<string, { price: string; compareAtPrice: string | null }>();
    for (const r of rows) {
      if (byVariant.has(r.variantId)) continue; // first row is highest priority due to ordering
      byVariant.set(r.variantId, { price: r.price, compareAtPrice: r.compareAtPrice ?? null });
    }
    return byVariant;
  }

  async bulkUpdateVariantPricing(
    items: Array<{
      variantId: string;
      price?: string;
      compareAtPrice?: string | null;
      mrp?: string | null;
      costPrice?: string | null;
      reason?: string;
    }>,
    adminUserId: string,
  ) {
    const updated: unknown[] = [];
    for (const i of items) {
      const priceNum = i.price != null && i.price !== '' ? parseMoney(i.price) : null;
      const mrpNum = i.mrp != null && i.mrp !== ''
        ? parseMoney(i.mrp)
        : i.compareAtPrice != null && i.compareAtPrice !== ''
          ? parseMoney(i.compareAtPrice)
          : null;
      if (priceNum != null && mrpNum != null && priceNum > mrpNum) {
        throw new Error(`sellingPrice (${formatCurrency(priceNum)}) cannot exceed MRP (${formatCurrency(mrpNum)}) for variant ${i.variantId}`);
      }
      const [row] = await this.repo.updateVariantPricing(i.variantId, {
        price: i.price as never,
        compareAtPrice: i.compareAtPrice as never,
        mrp: i.mrp as never,
        costPrice: i.costPrice as never,
      } as never);
      if (row) {
        await this.repo.insertHistory({
          entityType: 'product_variant',
          entityId: i.variantId,
          field: 'pricing',
          oldValue: null,
          newValue: JSON.stringify({ price: i.price, compareAtPrice: i.compareAtPrice, mrp: i.mrp, costPrice: i.costPrice }),
          reason: i.reason ?? null,
          changedBy: adminUserId,
        } as never);
        updated.push(row);
      }
    }
    return { updatedCount: updated.length };
  }

  listVariantSchedules(variantId: string) {
    return this.repo.listScheduledPricesForVariant(variantId);
  }

  createVariantSchedule(
    input: { variantId: string; name?: string; price: string; compareAtPrice?: string | null; startsAt: string; endsAt?: string | null; priority?: number },
    adminUserId: string,
  ) {
    return this.repo.createScheduledPrice({
      variantId: input.variantId,
      name: input.name ?? null,
      price: input.price,
      compareAtPrice: input.compareAtPrice ?? null,
      startsAt: new Date(input.startsAt),
      endsAt: input.endsAt ? new Date(input.endsAt) : null,
      priority: input.priority ?? 100,
      createdBy: adminUserId,
      updatedBy: adminUserId,
    } as never);
  }

  listCoupons() { return this.repo.list(); }
  listActiveCoupons(limit?: number) { return this.repo.listActive(limit); }
  async createCoupon(data: Record<string, unknown>) {
    const [c] = await this.repo.create({ ...data, code: (data.code as string).toUpperCase() } as never);
    return c;
  }
  async updateCoupon(id: string, data: Record<string, unknown>) {
    const [c] = await this.repo.update(id, data as never);
    if (!c) throw new NotFoundException('Coupon not found');
    return c;
  }
  async deleteCoupon(id: string) {
    const [c] = await this.repo.softDelete(id);
    if (!c) throw new NotFoundException('Coupon not found');
    return { message: 'Deleted' };
  }
}
