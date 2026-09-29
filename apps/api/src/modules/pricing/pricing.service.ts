import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { parseMoney, roundMoney, formatCurrency } from '@repo/utils';
import { CouponEngineService } from '../marketing/engines/coupon-engine.service';
import type { CartLineItem } from '../marketing/marketing.constants';
import { PricingRepository } from './pricing.repository';

/** numeric(12,2) — the widest amount the column can hold. */
const MAX_MONEY = 9_999_999_999.99;

const MONEY_LABELS = {
  price: 'Selling price',
  mrp: 'MRP',
  compareAtPrice: 'Compare-at price',
  costPrice: 'Cost price',
} as const;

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
    if (!items.length) return { updatedCount: 0 };

    // Every variant this call touches, read once. Validation must run against
    // the *merged* row (stored value + incoming patch), not against the patch
    // alone: the variant editor autosaves a single field, so an MRP-only patch
    // used to skip the "selling price ≤ MRP" rule entirely.
    const ids = [...new Set(items.map((i) => i.variantId))];
    const current = await this.repo.findVariantsForPricing(ids);
    const byId = new Map(current.map((v) => [v.id, v]));

    const missing = ids.filter((id) => !byId.has(id));
    if (missing.length) {
      throw new NotFoundException(`Variant not found: ${missing.join(', ')}`);
    }

    const errors: Array<{ field: string; message: string }> = [];
    const writes: Array<{
      variantId: string;
      patch: Record<string, string | null>;
      reason: string | null;
    }> = [];

    for (const i of items) {
      const row = byId.get(i.variantId)!;
      const patch: Record<string, string | null> = {};

      // `undefined` = field absent from the patch (leave it alone).
      // `null` / '' = operator cleared the field (write NULL).
      const money = (key: 'price' | 'compareAtPrice' | 'mrp' | 'costPrice', raw: string | null | undefined) => {
        if (raw === undefined) return undefined;
        if (raw === null || String(raw).trim() === '') {
          if (key === 'price') {
            errors.push({ field: `${i.variantId}.price`, message: 'Selling price is required.' });
            return undefined;
          }
          patch[key] = null;
          return null;
        }
        const n = parseMoney(raw);
        if (!Number.isFinite(n)) {
          errors.push({ field: `${i.variantId}.${key}`, message: `${MONEY_LABELS[key]} must be a number.` });
          return undefined;
        }
        if (n < 0) {
          errors.push({ field: `${i.variantId}.${key}`, message: `${MONEY_LABELS[key]} cannot be negative.` });
          return undefined;
        }
        if (n > MAX_MONEY) {
          errors.push({
            field: `${i.variantId}.${key}`,
            message: `${MONEY_LABELS[key]} cannot exceed ${formatCurrency(MAX_MONEY)}.`,
          });
          return undefined;
        }
        // numeric(12,2): keep the value as a fixed-scale decimal string all the
        // way to Postgres so no float ever represents a rupee amount.
        patch[key] = roundMoney(n).toFixed(2);
        return n;
      };

      const priceNum = money('price', i.price);
      const mrpNum = money('mrp', i.mrp);
      const compareNum = money('compareAtPrice', i.compareAtPrice);
      money('costPrice', i.costPrice);

      // Merge with what is already stored so a single-field edit still validates.
      const effectivePrice =
        priceNum !== undefined ? priceNum : row.price != null ? parseMoney(row.price) : null;
      const effectiveMrp =
        mrpNum !== undefined
          ? mrpNum
          : compareNum !== undefined
            ? compareNum
            : row.mrp != null
              ? parseMoney(row.mrp)
              : row.compareAtPrice != null
                ? parseMoney(row.compareAtPrice)
                : null;

      if (effectivePrice != null && effectivePrice <= 0) {
        errors.push({ field: `${i.variantId}.price`, message: 'Selling price must be greater than zero.' });
      }
      if (effectiveMrp != null && effectiveMrp > 0 && effectivePrice != null && effectivePrice > effectiveMrp) {
        errors.push({
          field: `${i.variantId}.mrp`,
          message: `Selling price ${formatCurrency(effectivePrice)} cannot exceed MRP ${formatCurrency(effectiveMrp)} (${row.sku}).`,
        });
      }

      if (Object.keys(patch).length) {
        writes.push({ variantId: i.variantId, patch, reason: i.reason ?? null });
      }
    }

    // All-or-nothing. The previous loop wrote as it went and threw on the first
    // bad row, so a "Save pricing" over ten variants could persist the first
    // three and silently drop the rest.
    if (errors.length) {
      throw new BadRequestException({
        message: errors[0]!.message,
        error: 'PRICING_VALIDATION_FAILED',
        details: errors,
      });
    }
    if (!writes.length) return { updatedCount: 0 };

    const updatedCount = await this.repo.applyVariantPricing(
      writes.map((w) => {
        const before = byId.get(w.variantId)!;
        return {
          variantId: w.variantId,
          patch: w.patch,
          history: {
            entityType: 'product_variant',
            entityId: w.variantId,
            field: 'pricing',
            oldValue: JSON.stringify({
              price: before.price,
              compareAtPrice: before.compareAtPrice,
              mrp: before.mrp,
              costPrice: before.costPrice,
            }),
            newValue: JSON.stringify(w.patch),
            reason: w.reason,
            changedBy: adminUserId,
          },
        };
      }),
    );

    // A price/MRP correction on a live product is an unpublished change, so the
    // wizard can offer "Publish Changes" instead of a dead "Published ✓".
    await this.repo.markProductsDirtyForVariants(writes.map((w) => w.variantId));

    return { updatedCount };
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
