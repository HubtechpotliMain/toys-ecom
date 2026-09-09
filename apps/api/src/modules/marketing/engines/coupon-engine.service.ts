import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { parseMoney } from '@repo/utils';
import { MarketingRepository } from '../marketing.repository';
import { DiscountCalculatorService } from './discount-calculator.service';
import type { CartLineItem, CouponValidationResult, DiscountContext } from '../marketing.constants';

@Injectable()
export class CouponEngineService {
  constructor(
    private readonly repo: MarketingRepository,
    private readonly calculator: DiscountCalculatorService,
  ) {}

  async validate(
    code: string,
    ctx: DiscountContext,
  ): Promise<CouponValidationResult> {
    const [coupon] = await this.repo.findCouponByCode(code);
    if (!coupon) throw new NotFoundException('Coupon not found');

    await this.checkRules(coupon as Parameters<typeof this.checkRules>[0], ctx);

    const applicability = await this.repo.getCouponApplicability(coupon.id);
    const eligibleItems = this.calculator.filterEligibleItems(
      ctx.lineItems,
      applicability as Array<{ entityType: string; entityId: string }>,
    );
    const eligibleSubtotal = applicability.length
      ? this.calculator.eligibleSubtotal(eligibleItems)
      : ctx.subtotal;

    if (applicability.length && eligibleSubtotal <= 0) {
      throw new BadRequestException({
        code: 'NOT_APPLICABLE_TO_ITEMS',
        message: 'This coupon is not applicable to the items in your cart.',
      });
    }

    const result = this.calculator.calculate(coupon, ctx, eligibleSubtotal);

    return {
      code: coupon.code,
      type: coupon.type,
      category: (coupon as { category?: string }).category ?? 'standard',
      discount: result.discount.toFixed(2),
      freeShipping: result.freeShipping,
      couponId: coupon.id,
      message: result.message,
    };
  }

  async apply(code: string, ctx: DiscountContext) {
    const result = await this.validate(code, ctx);
    return result;
  }

  /** Idempotent per order; see MarketingRepository.recordCouponUsageAtomic. */
  recordUsage(couponId: string, userId: string, orderId: string, discountAmount: string) {
    return this.repo.recordCouponUsageAtomic({ couponId, userId, orderId, discountAmount });
  }

  private async checkRules(
    coupon: {
      id: string;
      minOrderAmount?: string | null;
      usageLimit?: number | null;
      usageCount: number;
      perUserLimit?: number | null;
      category: string;
    },
    ctx: DiscountContext,
  ) {
    if (coupon.minOrderAmount && ctx.subtotal < parseMoney(coupon.minOrderAmount)) {
      throw new BadRequestException({
        code: 'MINIMUM_ORDER_VALUE_NOT_MET',
        message: `Add ₹${Math.ceil(parseMoney(coupon.minOrderAmount) - ctx.subtotal)} more to use this coupon (minimum ₹${coupon.minOrderAmount}).`,
      });
    }
    if (coupon.usageLimit && coupon.usageCount >= coupon.usageLimit) {
      throw new BadRequestException({
        code: 'USAGE_LIMIT_REACHED',
        message: 'This coupon has reached its usage limit.',
      });
    }
    if (ctx.userId && coupon.perUserLimit) {
      const [usage] = await this.repo.countUserCouponUsage(coupon.id, ctx.userId);
      if (Number(usage?.count ?? 0) >= coupon.perUserLimit) {
        throw new BadRequestException({
          code: 'USER_USAGE_LIMIT_REACHED',
          message: 'You have already used this coupon the maximum number of times allowed.',
        });
      }
    }
    if (coupon.category === 'first_order' && ctx.userId) {
      const isFirst = ctx.isFirstOrder ?? await this.isFirstOrder(ctx.userId);
      if (!isFirst) {
        throw new BadRequestException({
          code: 'FIRST_ORDER_ONLY',
          message: 'This coupon is valid for your first order only.',
        });
      }
    }
  }

  private async isFirstOrder(userId: string): Promise<boolean> {
    const result = await this.repo.countUserOrders(userId);
    return ((result[0]?.count) ?? 0) === 0;
  }

  /** Backward-compatible simple validation (subtotal only) */
  async validateSimple(code: string, subtotal: number, userId?: string, lineItems: CartLineItem[] = []) {
    return this.validate(code, { subtotal, lineItems, userId });
  }
}
