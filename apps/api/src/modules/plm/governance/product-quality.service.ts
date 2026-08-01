import { Injectable } from '@nestjs/common';
import type { ProductReadiness, QualityBadge, ReadinessDashboard } from '@repo/types';
import { PlmGovernanceRepository } from './plm-governance.repository';
import { CatalogService } from '../../catalog/catalog.service';
import { SettingsRepository } from '../../settings/settings.repository';

@Injectable()
export class ProductQualityService {
  constructor(
    private readonly repo: PlmGovernanceRepository,
    private readonly catalog: CatalogService,
    private readonly settingsRepo: SettingsRepository,
  ) {}

  async evaluate(productId: string): Promise<ProductReadiness> {
    const product = await this.catalog.getProductView(productId);
    const [sig] = await this.repo.qualitySignals(productId);

    const hasName = Boolean(product.general.name?.trim());
    const hasDesc = Boolean(product.general.shortDescription?.trim()) && Boolean(product.general.description?.trim());
    const hasCategory = Boolean(product.general.category?.id);
    const hasBrand = Boolean(product.general.brand?.id);
    const imageCount = sig?.image_count ?? 0;
    const altCoverage = imageCount > 0 ? (sig?.alt_count ?? 0) / imageCount : 0;
    const hasVariants = (sig?.variant_count ?? 0) > 0;
    const hasInventory = (sig?.inventory_rows ?? 0) > 0;
    const hasSeo = Boolean(product.seo?.metaTitle?.trim()) && Boolean(product.seo?.metaDescription?.trim());
    const hasSpecs = (sig?.spec_count ?? 0) > 0;
    const hasAge = product.general.ageMin != null || product.general.ageMax != null;
    const hasVideo = (sig?.doc_count ?? 0) > 0;
    const defaultVariant = product.variants?.[0];
    const hasPricing = hasVariants && defaultVariant != null && Number(defaultVariant.pricing.sellingPrice) > 0;
    const hasShipping = Boolean(defaultVariant?.weightGrams) || Boolean(defaultVariant?.dimensions?.lengthCm);

    const checklist: ProductReadiness['checklist'] = [
      { key: 'name', label: 'Product name', status: hasName ? 'ok' : 'missing', suggestion: hasName ? undefined : 'Add a clear product name' },
      { key: 'description', label: 'Description', status: hasDesc ? 'ok' : 'missing', suggestion: hasDesc ? undefined : 'Add short and long descriptions' },
      { key: 'images', label: 'Product images', status: imageCount > 0 ? 'ok' : 'missing' },
      { key: 'alt_text', label: 'Image alt text', status: altCoverage >= 0.8 ? 'ok' : imageCount > 0 ? 'warn' : 'missing' },
      { key: 'variants', label: 'Variants', status: hasVariants ? 'ok' : 'missing' },
      { key: 'pricing', label: 'Pricing', status: hasPricing ? 'ok' : 'missing' },
      { key: 'inventory', label: 'Inventory', status: hasInventory ? 'ok' : 'missing' },
      { key: 'shipping', label: 'Shipping dimensions', status: hasShipping ? 'ok' : 'warn' },
      { key: 'seo', label: 'SEO metadata', status: hasSeo ? 'ok' : 'warn' },
      { key: 'category', label: 'Category', status: hasCategory ? 'ok' : 'missing' },
      { key: 'brand', label: 'Brand', status: hasBrand ? 'ok' : 'warn' },
      { key: 'specifications', label: 'Specifications', status: hasSpecs ? 'ok' : 'warn' },
      { key: 'age', label: 'Age recommendation', status: hasAge ? 'ok' : 'warn' },
      { key: 'video', label: 'Product video / docs', status: hasVideo ? 'ok' : 'warn' },
    ];

    const weights: Record<string, number> = {
      name: 5, description: 10, images: 15, alt_text: 5, variants: 10, pricing: 10,
      inventory: 10, shipping: 10, seo: 15, category: 5, brand: 3, specifications: 5, age: 2,
    };
    let weighted = 0;
    let totalWeight = 0;
    for (const item of checklist) {
      const w = weights[item.key] ?? 5;
      totalWeight += w;
      if (item.status === 'ok') weighted += w;
      else if (item.status === 'warn') weighted += w * 0.5;
    }
    const overallScore = Math.round((weighted / totalWeight) * 100);

    const mandatory = ['name', 'description', 'images', 'variants', 'pricing', 'inventory', 'category'];
    const missingMandatory = checklist.filter((c) => mandatory.includes(c.key) && c.status !== 'ok').map((c) => c.label);
    const publishReadyPercent = Math.round(
      ((mandatory.length - missingMandatory.length) / mandatory.length) * 100,
    );

    const estimatedSeoScore = Math.round(
      ([hasSeo, altCoverage >= 0.5, hasDesc, imageCount > 0].filter(Boolean).length / 4) * 100,
    );

    const badge: QualityBadge =
      overallScore >= 90 ? 'excellent' : overallScore >= 75 ? 'good' : overallScore >= 50 ? 'needs_improvement' : 'critical';

    const estimatedConversion: ProductReadiness['estimatedConversion'] =
      overallScore >= 85 && hasInventory ? 'high' : overallScore >= 60 ? 'medium' : 'low';

    return {
      overallScore,
      publishReadyPercent,
      badge,
      checklist,
      estimatedSeoScore,
      estimatedConversion,
      missingMandatory,
    };
  }

  async readinessDashboard(): Promise<ReadinessDashboard> {
    // Use fast SQL aggregation to avoid N+1 evaluate() calls per product
    const fastStats = await this.repo.fastReadinessDashboard();

    // For detailed topMissing, evaluate a small sample (max 20) of non-published products
    const rows = await this.repo.listProductsForReadiness(20);
    const missingCounts = new Map<string, number>();

    // Run in parallel batches of 5 to avoid overwhelming the DB
    const BATCH = 5;
    for (let i = 0; i < rows.length; i += BATCH) {
      const batch = rows.slice(i, i + BATCH);
      await Promise.all(
        batch.map(async (row) => {
          if (row.status === 'published' || row.status === 'archived') return;
          try {
            const readiness = await this.evaluate(row.id);
            for (const m of readiness.missingMandatory) {
              missingCounts.set(m, (missingCounts.get(m) ?? 0) + 1);
            }
          } catch {
            // best-effort
          }
        }),
      );
    }

    const topMissing = [...missingCounts.entries()]
      .map(([key, count]) => ({ key, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8);

    return {
      readyToPublish: fastStats.readyToPublish,
      blocked: fastStats.blocked,
      needsImprovement: fastStats.needsImprovement,
      topMissing,
    };
  }

  async getPublishThresholds() {
    const [completenessRow] = await this.settingsRepo.findSetting('plm.publish.min_completeness');
    const [qualityRow] = await this.settingsRepo.findSetting('plm.quality.min_publish_score');
    const [approvalRow] = await this.settingsRepo.findSetting('plm.workflow.require_approval_before_publish');
    return {
      minCompleteness: completenessRow ? Number(completenessRow.value) : 90,
      minQualityScore: qualityRow ? Number(qualityRow.value) : 85,
      requireApproval: approvalRow ? approvalRow.value !== 'false' : true,
    };
  }
}
