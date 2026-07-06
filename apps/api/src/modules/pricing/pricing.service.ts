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

  listCoupons() { return this.repo.list(); }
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
