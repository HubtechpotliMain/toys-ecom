import { Injectable, NotFoundException } from '@nestjs/common';
import { MarketingRepository } from '../marketing.repository';

@Injectable()
export class AbTestEngineService {
  constructor(private readonly repo: MarketingRepository) {}

  listTests() {
    return this.repo.listAbTests();
  }

  async getTest(slug: string) {
    const test = await this.repo.findAbTestBySlug(slug);
    if (!test) throw new NotFoundException('A/B test not found');
    const variants = await this.repo.getAbTestVariants(test.id);
    return { ...test, variants };
  }

  /** Deterministic variant assignment based on userId hash */
  async assignVariant(testSlug: string, userId: string) {
    const test = await this.repo.findAbTestBySlug(testSlug);
    if (!test || test.status !== 'running') return null;

    const variants = await this.repo.getAbTestVariants(test.id);
    if (!variants.length) return null;

    const hash = [...userId].reduce((a, c) => a + c.charCodeAt(0), 0);
    const idx = hash % variants.length;
    const variant = variants[idx]!;

    await this.repo.recordAbImpression(variant.id);
    return { testId: test.id, variantId: variant.id, variantName: variant.name, config: variant.variantConfig };
  }

  async recordConversion(testSlug: string, variantId: string) {
    await this.repo.recordAbConversion(variantId);
    return { testSlug, variantId };
  }

  async getWinner(testSlug: string) {
    const { variants, ...test } = await this.getTest(testSlug);
    if (!variants.length) return null;

    const ranked = [...variants].sort((a, b) => {
      const rateA = a.impressions > 0 ? a.conversions / a.impressions : 0;
      const rateB = b.impressions > 0 ? b.conversions / b.impressions : 0;
      return rateB - rateA;
    });

    const winner = ranked[0]!;
    return {
      test,
      winner: {
        id: winner.id,
        name: winner.name,
        impressions: winner.impressions,
        conversions: winner.conversions,
        conversionRate: winner.impressions > 0 ? ((winner.conversions / winner.impressions) * 100).toFixed(2) : '0',
      },
      variants: ranked.map((v) => ({
        id: v.id,
        name: v.name,
        impressions: v.impressions,
        conversions: v.conversions,
        conversionRate: v.impressions > 0 ? ((v.conversions / v.impressions) * 100).toFixed(2) : '0',
      })),
    };
  }
}
