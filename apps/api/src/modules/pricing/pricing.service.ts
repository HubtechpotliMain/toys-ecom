import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { parseMoney, roundMoney } from '@repo/utils';
import { PricingRepository } from './pricing.repository';

@Injectable()
export class PricingService {
  constructor(private readonly repo: PricingRepository) {}

  calculateDiscount(coupon: { type: string; value: string; maxDiscount?: string | null }, subtotal: number) {
    const value = parseMoney(coupon.value);
    let discount = coupon.type === 'percentage' ? roundMoney(subtotal * value / 100) : value;
    if (coupon.maxDiscount) discount = Math.min(discount, parseMoney(coupon.maxDiscount));
    return Math.min(discount, subtotal);
  }

  async validateCoupon(code: string, subtotal: number, userId?: string) {
    const [coupon] = await this.repo.findByCode(code);
    if (!coupon) throw new NotFoundException('Coupon not found');
    if (coupon.minOrderAmount && subtotal < parseMoney(coupon.minOrderAmount)) throw new BadRequestException('Minimum order amount not met');
    if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) throw new BadRequestException('Coupon usage limit reached');
    if (userId && coupon.perUserLimit) {
      const usage = await this.repo.countUserUsage(coupon.id, userId);
      const count = usage[0]?.count ?? 0;
      if (Number(count) >= coupon.perUserLimit) throw new BadRequestException('Coupon already used');
    }
    const discount = this.calculateDiscount(coupon, subtotal);
    return { code: coupon.code, discount: discount.toFixed(2), type: coupon.type };
  }

  async applyCoupon(code: string, subtotal: number, userId: string) {
    const result = await this.validateCoupon(code, subtotal, userId);
    const [coupon] = await this.repo.findByCode(code);
    return { ...result, couponId: coupon!.id };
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
}
