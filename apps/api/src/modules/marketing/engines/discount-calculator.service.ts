import { Injectable } from '@nestjs/common';
import { parseMoney, roundMoney } from '@repo/utils';
import type { CartLineItem, DiscountContext } from '../marketing.constants';

export interface DiscountBreakdown {
  discount: number;
  freeShipping: boolean;
  eligibleSubtotal: number;
  message?: string;
}

@Injectable()
export class DiscountCalculatorService {
  /** Compute discount for a coupon against cart line items */
  calculate(
    coupon: {
      type: string;
      value: string;
      maxDiscount?: string | null;
      buyX?: number | null;
      getY?: number | null;
    },
    ctx: DiscountContext,
    eligibleSubtotal?: number,
  ): DiscountBreakdown {
    const base = eligibleSubtotal ?? ctx.subtotal;

    switch (coupon.type) {
      case 'free_shipping':
        return {
          discount: 0,
          freeShipping: true,
          eligibleSubtotal: base,
          message: 'Free shipping applied',
        };

      case 'buy_x_get_y': {
        const buyX = coupon.buyX ?? 2;
        const getY = coupon.getY ?? 1;
        const totalQty = ctx.lineItems.reduce((s, i) => s + i.quantity, 0);
        const sets = Math.floor(totalQty / (buyX + getY));
        if (sets <= 0) return { discount: 0, freeShipping: false, eligibleSubtotal: base };

        const sortedPrices = ctx.lineItems
          .flatMap((i) => Array(i.quantity).fill(parseMoney(i.price)))
          .sort((a, b) => a - b);
        const freeItems = sortedPrices.slice(0, sets * getY);
        const discount = roundMoney(freeItems.reduce((s, p) => s + p, 0));
        return { discount, freeShipping: false, eligibleSubtotal: base, message: `Buy ${buyX} Get ${getY} applied` };
      }

      case 'fixed': {
        const value = parseMoney(coupon.value);
        let discount = Math.min(value, base);
        if (coupon.maxDiscount) discount = Math.min(discount, parseMoney(coupon.maxDiscount));
        return { discount: roundMoney(discount), freeShipping: false, eligibleSubtotal: base };
      }

      case 'percentage':
      default: {
        const pct = parseMoney(coupon.value);
        let discount = roundMoney(base * pct / 100);
        if (coupon.maxDiscount) discount = Math.min(discount, parseMoney(coupon.maxDiscount));
        discount = Math.min(discount, base);
        return { discount: roundMoney(discount), freeShipping: false, eligibleSubtotal: base };
      }
    }
  }

  /** Filter line items to those matching applicability rules */
  filterEligibleItems(
    lineItems: CartLineItem[],
    applicability: Array<{ entityType: string; entityId: string }>,
  ): CartLineItem[] {
    if (!applicability.length) return lineItems;

    const byType = new Map<string, Set<string>>();
    for (const a of applicability) {
      if (!byType.has(a.entityType)) byType.set(a.entityType, new Set());
      byType.get(a.entityType)!.add(a.entityId);
    }

    return lineItems.filter((item) => {
      for (const [entityType, ids] of byType) {
        switch (entityType) {
          case 'product': if (ids.has(item.productId)) return true; break;
          case 'category': if (item.categoryId && ids.has(item.categoryId)) return true; break;
          case 'brand': if (item.brandId && ids.has(item.brandId)) return true; break;
          case 'collection': if (item.collectionIds?.some((c) => ids.has(c))) return true; break;
        }
      }
      return false;
    });
  }

  eligibleSubtotal(items: CartLineItem[]): number {
    return roundMoney(items.reduce((s, i) => s + parseMoney(i.price) * i.quantity, 0));
  }
}
