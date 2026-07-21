import { Injectable, NotFoundException } from '@nestjs/common';
import { parseMoney, roundMoney } from '@repo/utils';
import { MarketingRepository } from '../marketing.repository';
import { DiscountCalculatorService } from './discount-calculator.service';

@Injectable()
export class PromotionEngineService {
  constructor(
    private readonly repo: MarketingRepository,
    private readonly calculator: DiscountCalculatorService,
  ) {}

  listActive(type?: string, limit?: number) {
    return this.repo.listActivePromotions({ type, limit });
  }

  async getBySlug(slug: string) {
    const [promo] = await this.repo.findPromotionBySlug(slug);
    if (!promo) throw new NotFoundException('Promotion not found');

    const [products, categories, brands, collections] = await Promise.all([
      this.repo.getPromotionProducts(promo.id),
      this.repo.getPromotionCategories(promo.id),
      this.repo.getPromotionBrands(promo.id),
      this.repo.getPromotionCollections(promo.id),
    ]);

    return {
      ...promo,
      products: products.map((p) => p.productId),
      categories: categories.map((c) => c.categoryId),
      brands: brands.map((b) => b.brandId),
      collections: collections.map((c) => c.collectionId),
    };
  }

  /** Calculate promotion discount for a product price */
  calculateProductDiscount(
    promo: { discountType: string; discountValue: string; maxDiscount?: string | null },
    price: number,
  ): number {
    const result = this.calculator.calculate(
      { type: promo.discountType, value: promo.discountValue, maxDiscount: promo.maxDiscount },
      { subtotal: price, lineItems: [{ productId: '', price: price.toFixed(2), quantity: 1 }] },
    );
    return result.discount;
  }

  /** Get best active promotion discount for a product */
  async getBestPromotionForProduct(productId: string, categoryId?: string, brandId?: string, price?: number) {
    const active = await this.repo.listActivePromotions({ limit: 50 });
    let bestDiscount = 0;
    let bestPromo = null;

    for (const promo of active) {
      const [products, categories, brands] = await Promise.all([
        this.repo.getPromotionProducts(promo.id),
        this.repo.getPromotionCategories(promo.id),
        this.repo.getPromotionBrands(promo.id),
      ]);

      const productIds = products.map((p) => p.productId);
      const categoryIds = categories.map((c) => c.categoryId);
      const brandIds = brands.map((b) => b.brandId);

      const hasScope = productIds.length || categoryIds.length || brandIds.length;
      if (hasScope) {
        const matches =
          productIds.includes(productId) ||
          (categoryId && categoryIds.includes(categoryId)) ||
          (brandId && brandIds.includes(brandId));
        if (!matches) continue;
      }

      if (price != null) {
        const discount = this.calculateProductDiscount(promo, price);
        if (discount > bestDiscount) {
          bestDiscount = discount;
          bestPromo = promo;
        }
      } else {
        bestPromo = promo;
        break;
      }
    }

    if (!bestPromo) return null;
    return {
      promotion: bestPromo,
      discount: price != null ? roundMoney(bestDiscount).toFixed(2) : null,
      salePrice: price != null ? roundMoney(price - bestDiscount).toFixed(2) : null,
    };
  }
}
