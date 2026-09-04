import { BadRequestException, Injectable, NotFoundException, ConflictException } from '@nestjs/common';
import { isUniqueViolation } from '@repo/database';
import { MarketingRepository } from './marketing.repository';
import { CouponEngineService } from './engines/coupon-engine.service';
import { PromotionEngineService } from './engines/promotion-engine.service';
import { SegmentEngineService } from './engines/segment-engine.service';
import { MarketingAiEngineService } from './engines/marketing-ai-engine.service';
import { MarketingAnalyticsService } from './engines/marketing-analytics.service';
import { AbTestEngineService } from './engines/ab-test-engine.service';
import type { CartLineItem, DiscountContext } from './marketing.constants';
import type { MarketingChannel } from '../ai/services/marketing-ai.service';

@Injectable()
export class MarketingService {
  constructor(
    private readonly repo: MarketingRepository,
    private readonly couponEngine: CouponEngineService,
    private readonly promotionEngine: PromotionEngineService,
    private readonly segments: SegmentEngineService,
    private readonly ai: MarketingAiEngineService,
    private readonly analytics: MarketingAnalyticsService,
    private readonly abTests: AbTestEngineService,
  ) {}

  getOverview() {
    return this.repo.getOverviewStats();
  }

  // ─── Coupons ───────────────────────────────────────────────────────────────

  async listCoupons(opts: { q?: string; page?: number; limit?: number } = {}) {
    const limit = Math.min(Math.max(opts.limit ?? 50, 1), 200);
    const offset = (Math.max(opts.page ?? 1, 1) - 1) * limit;
    // No try/catch: a failing SELECT here previously returned [] and hid a
    // missing-column schema drift in production for weeks. Let it surface.
    return this.repo.listCoupons({ q: opts.q, limit, offset });
  }

  async getCoupon(id: string) {
    const [coupon] = await this.repo.findCouponById(id);
    if (!coupon) throw new NotFoundException('Coupon not found');
    const applicability = await this.repo.getCouponApplicability(id);
    const usage = await this.repo.listCouponUsage(id);
    return { ...coupon, applicability, usage };
  }

  /**
   * A percentage coupon with value > 100 would increase the order total
   * rather than discount it (DiscountCalculatorService.calculate's
   * 'percentage' branch does `base * value / 100` with no upper clamp on
   * `value` itself), and expiresAt/endsAt before startsAt silently produces
   * a coupon/promotion that can never be valid. The DTOs already reject
   * negative values; this catches the type-dependent and cross-field rules
   * DTOs can't express.
   */
  private assertValidDiscount(type: string, value: number, startsAt?: string, expiresAt?: string) {
    if (type === 'percentage' && value > 100) {
      throw new BadRequestException('Percentage value cannot exceed 100');
    }
    if (startsAt && expiresAt && new Date(expiresAt).getTime() <= new Date(startsAt).getTime()) {
      throw new BadRequestException('Expiry/end date must be after the start date');
    }
  }

  /**
   * The DTOs validate startsAt/expiresAt as ISO strings; the Drizzle timestamp
   * columns need Date objects (a string makes the driver mapper throw
   * "value.toISOString is not a function" — a 500 from the admin form for any
   * coupon with a date). Coerce here, once, for both create and update.
   */
  private coerceCouponDates(data: Record<string, unknown>): void {
    for (const key of ['startsAt', 'expiresAt'] as const) {
      if (!(key in data)) continue;
      const v = data[key];
      if (v == null || v === '') {
        data[key] = null;
        continue;
      }
      if (v instanceof Date) continue;
      const d = new Date(String(v));
      if (Number.isNaN(d.getTime())) throw new BadRequestException(`${key} is not a valid date`);
      data[key] = d;
    }
  }

  async createCoupon(data: Record<string, unknown>, adminUserId?: string) {
    const applicability = (data.applicability as Array<{ entityType: string; entityId: string }>) ?? [];
    delete data.applicability;
    this.coerceCouponDates(data);
    this.assertValidDiscount(
      String(data.type),
      Number(data.value),
      data.startsAt ? (data.startsAt as Date).toISOString() : undefined,
      data.expiresAt ? (data.expiresAt as Date).toISOString() : undefined,
    );

    const code = String(data.code).toUpperCase();
    const [clash] = await this.repo.findCouponByCodeAnyState(code);
    if (clash) throw new ConflictException(`Coupon code ${code} already exists`);

    let coupon;
    try {
      [coupon] = await this.repo.createCoupon({
        ...data,
        code,
        createdBy: adminUserId,
        updatedBy: adminUserId,
      } as never);
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException(`Coupon code ${code} already exists`);
      throw err;
    }

    if (applicability.length) {
      await this.repo.setCouponApplicability(coupon!.id, applicability);
    }
    return coupon;
  }

  async updateCoupon(id: string, data: Record<string, unknown>, adminUserId?: string) {
    const applicability = data.applicability as Array<{ entityType: string; entityId: string }> | undefined;
    delete data.applicability;
    this.coerceCouponDates(data);

    if (data.type !== undefined || data.value !== undefined || data.startsAt !== undefined || data.expiresAt !== undefined) {
      const [existing] = await this.repo.findCouponById(id);
      if (!existing) throw new NotFoundException('Coupon not found');
      const startsAt = data.startsAt === undefined ? existing.startsAt : (data.startsAt as Date | null);
      const expiresAt = data.expiresAt === undefined ? existing.expiresAt : (data.expiresAt as Date | null);
      this.assertValidDiscount(
        String(data.type ?? existing.type),
        Number(data.value ?? existing.value),
        startsAt?.toISOString(),
        expiresAt?.toISOString(),
      );
    }

    if (typeof data.code === 'string') {
      const nextCode = data.code.toUpperCase();
      data.code = nextCode;
      const [clash] = await this.repo.findCouponByCodeAnyState(nextCode);
      if (clash && clash.id !== id) throw new ConflictException(`Coupon code ${data.code} already exists`);
    }
    let coupon;
    try {
      [coupon] = await this.repo.updateCoupon(id, { ...data, updatedBy: adminUserId } as never);
    } catch (err) {
      if (isUniqueViolation(err)) throw new ConflictException(`Coupon code ${String(data.code)} already exists`);
      throw err;
    }
    if (!coupon) throw new NotFoundException('Coupon not found');

    if (applicability !== undefined) {
      await this.repo.setCouponApplicability(id, applicability);
    }
    return coupon;
  }

  deleteCoupon(id: string, adminUserId?: string) {
    return this.repo.softDeleteCoupon(id, adminUserId);
  }

  validateCoupon(code: string, subtotal: number, userId?: string, lineItems: CartLineItem[] = []) {
    const ctx: DiscountContext = { subtotal, lineItems, userId };
    return this.couponEngine.validate(code, ctx);
  }

  // ─── Promotions ────────────────────────────────────────────────────────────

  listPromotions(opts: { q?: string; page?: number; limit?: number } = {}) {
    const limit = opts.limit ?? 50;
    const offset = ((opts.page ?? 1) - 1) * limit;
    return this.repo.listPromotions({ q: opts.q, limit, offset });
  }

  getPromotion(id: string) {
    return this.repo.findPromotionById(id).then(([p]) => {
      if (!p) throw new NotFoundException('Promotion not found');
      return p;
    });
  }

  async createPromotion(data: Record<string, unknown>, adminUserId?: string) {
    const productIds = (data.productIds as string[]) ?? [];
    delete data.productIds;
    this.assertValidDiscount(
      String(data.discountType),
      Number(data.discountValue),
      data.startsAt as string | undefined,
      data.endsAt as string | undefined,
    );

    const [promo] = await this.repo.createPromotion({
      ...data,
      createdBy: adminUserId,
      updatedBy: adminUserId,
    } as never);

    if (productIds.length) {
      await this.repo.setPromotionProducts(promo!.id, productIds);
    }
    return promo;
  }

  async updatePromotion(id: string, data: Record<string, unknown>, adminUserId?: string) {
    const productIds = data.productIds as string[] | undefined;
    delete data.productIds;

    if (
      data.discountType !== undefined ||
      data.discountValue !== undefined ||
      data.startsAt !== undefined ||
      data.endsAt !== undefined
    ) {
      const [existing] = await this.repo.findPromotionById(id);
      if (!existing) throw new NotFoundException('Promotion not found');
      this.assertValidDiscount(
        String(data.discountType ?? existing.discountType),
        Number(data.discountValue ?? existing.discountValue),
        (data.startsAt as string | undefined) ?? existing.startsAt?.toISOString(),
        (data.endsAt as string | undefined) ?? existing.endsAt?.toISOString(),
      );
    }

    const [promo] = await this.repo.updatePromotion(id, { ...data, updatedBy: adminUserId } as never);
    if (!promo) throw new NotFoundException('Promotion not found');

    if (productIds !== undefined) {
      await this.repo.setPromotionProducts(id, productIds);
    }
    return promo;
  }

  deletePromotion(id: string, adminUserId?: string) {
    return this.repo.softDeletePromotion(id, adminUserId);
  }

  listActivePromotions(type?: string, limit?: number) {
    return this.promotionEngine.listActive(type, limit);
  }

  getPromotionBySlug(slug: string) {
    return this.promotionEngine.getBySlug(slug);
  }

  // ─── Segments ──────────────────────────────────────────────────────────────

  listSegments() {
    return this.segments.listActive();
  }

  // ─── Automations ───────────────────────────────────────────────────────────

  listAutomations() {
    return this.repo.listAutomationWorkflows();
  }

  // ─── Analytics (Phase 13.6) ────────────────────────────────────────────────

  getAnalyticsDashboard(days?: number) {
    return this.analytics.getDashboard(days);
  }

  getRoiReport(days?: number) {
    return this.analytics.getRoiReport(days);
  }

  // ─── A/B Tests (Phase 13.6) ────────────────────────────────────────────────

  listAbTests() {
    return this.abTests.listTests();
  }

  getAbTest(slug: string) {
    return this.abTests.getTest(slug);
  }

  getAbTestWinner(slug: string) {
    return this.abTests.getWinner(slug);
  }

  // ─── AI Marketing (Phase 13.5) ─────────────────────────────────────────────

  generateCampaignPackage(input: {
    name: string;
    goal: string;
    audience?: string;
    channels?: MarketingChannel[];
  }, adminUserId: string) {
    return this.ai.generateCampaignPackage(input, adminUserId);
  }

  suggestSegments(goal: string, adminUserId: string, existingSegments?: string) {
    return this.ai.suggestSegments({ goal, existingSegments }, adminUserId);
  }

  suggestOffers(input: { goal: string; averageOrderValue?: string; topCategories?: string }, adminUserId: string) {
    return this.ai.suggestOffers(input, adminUserId);
  }

  generateCampaignCopy(input: Parameters<MarketingAiEngineService['generateCampaignCopy']>[0], adminUserId: string) {
    return this.ai.generateCampaignCopy(input, adminUserId);
  }

  generateEmailCopy(input: Parameters<MarketingAiEngineService['generateEmailCopy']>[0], adminUserId: string) {
    return this.ai.generateEmailCopy(input, adminUserId);
  }
}
