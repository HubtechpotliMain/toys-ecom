import { Injectable } from '@nestjs/common';
import type { ProductValidationResult, ValidationDashboard } from '@repo/types';
import { ProductQualityService } from '../governance/product-quality.service';
import { CatalogService } from '../../catalog/catalog.service';
import { PlmGovernanceRepository } from '../governance/plm-governance.repository';
import { PlmRepository } from '../plm.repository';

@Injectable()
export class ProductValidationService {
  constructor(
    private readonly quality: ProductQualityService,
    private readonly catalog: CatalogService,
    private readonly repo: PlmGovernanceRepository,
    private readonly plmRepo: PlmRepository,
  ) {}

  async validate(productId: string, canOverride = false): Promise<ProductValidationResult> {
    const readiness = await this.quality.evaluate(productId);
    const product = await this.catalog.getProductView(productId);
    const [sig] = await this.repo.qualitySignals(productId);

    const slug = product.slug?.trim() ?? '';
    const duplicateSlug = slug ? await this.plmRepo.findOtherProductBySlug(slug, productId) : null;

    const variants = await this.plmRepo.listProductVariants(productId);
    const skuConflicts = await Promise.all(
      variants
        .filter((v) => v.sku?.trim())
        .map((v) => this.plmRepo.findVariantSkuConflict(v.sku, productId)),
    );
    const duplicateSku = skuConflicts.some(Boolean);

    const barcodeConflicts = await Promise.all(
      variants
        .filter((v) => v.barcode?.trim())
        .map((v) => this.plmRepo.findVariantBarcodeConflict(v.barcode!, productId)),
    );
    const duplicateBarcode = barcodeConflicts.some(Boolean);

    const hasBrand = Boolean(product.general.brand?.id);
    const hasBasePrice = Number(product.pricing.sellingPrice) > 0;
    const hasFaqs = product.content.some((c) => c.section === 'faqs' && Array.isArray(c.items) && c.items.length > 0);
    const hasLearning = product.content.some((c) =>
      ['learning_benefits', 'development_benefits'].includes(c.section),
    );

    const extraChecks = [
      { key: 'slug', label: 'URL slug', section: 'Product Information', severity: 'critical' as const, ok: Boolean(slug) },
      { key: 'duplicate_slug', label: 'Duplicate slug', section: 'Product Information', severity: 'critical' as const, ok: !duplicateSlug },
      { key: 'brand', label: 'Brand', section: 'Product Information', severity: 'critical' as const, ok: hasBrand },
      { key: 'duplicate_sku', label: 'Duplicate SKU', section: 'Variants', severity: 'critical' as const, ok: !duplicateSku },
      { key: 'duplicate_barcode', label: 'Duplicate barcode', section: 'Variants', severity: 'critical' as const, ok: !duplicateBarcode },
      { key: 'base_price', label: 'Base price', section: 'Pricing', severity: 'critical' as const, ok: hasBasePrice },
      { key: 'collection', label: 'Collection', section: 'Product Information', severity: 'warning' as const, ok: (product.general.collectionIds?.length ?? 0) > 0 },
      { key: 'mrp', label: 'MRP', section: 'Pricing', severity: 'warning' as const, ok: product.variants.every((v) => {
        const mrpRaw = v.pricing.mrp;
        if (mrpRaw == null || String(mrpRaw).trim() === '') return true;
        const mrp = Number(mrpRaw);
        const price = Number(v.pricing.sellingPrice);
        return Number.isFinite(mrp) && Number.isFinite(price) && mrp >= price;
      }) },
      { key: 'primary_image', label: 'Primary image', section: 'Images', severity: 'critical' as const, ok: (sig?.image_count ?? 0) > 0 },
      { key: 'gallery', label: 'Image gallery', section: 'Images', severity: 'critical' as const, ok: (sig?.image_count ?? 0) >= 1 },
      { key: 'meta_keywords', label: 'Meta keywords', section: 'SEO', severity: 'warning' as const, ok: Boolean(product.seo?.focusKeyword?.trim()) },
      { key: 'faqs', label: 'FAQs', section: 'AI Content', severity: 'warning' as const, ok: hasFaqs },
      { key: 'safety', label: 'Safety information', section: 'AI Content', severity: 'warning' as const, ok: Boolean(product.compliance?.safetyWarning || product.compliance?.bisNumber) },
      { key: 'learning_benefits', label: 'Learning benefits', section: 'AI Content', severity: 'warning' as const, ok: hasLearning },
      { key: 'return_policy', label: 'Return policy', section: 'Product Information', severity: 'warning' as const, ok: Boolean(product.compliance?.returnPolicy) },
      { key: 'gift_info', label: 'Gift information', section: 'Product Information', severity: 'warning' as const, ok: Boolean(product.gifting) },
      { key: 'safety_cert', label: 'Safety certificate', section: 'AI Content', severity: 'warning' as const, ok: (sig?.doc_count ?? 0) > 0 },
    ];

    const checklist = [
      ...readiness.checklist
        .filter((c) => c.key !== 'brand')
        .map((c) => ({
        key: c.key,
        label: c.label,
        section: this.sectionFor(c.key),
        severity: readiness.missingMandatory.includes(c.label) ? 'critical' as const : c.status === 'warn' ? 'warning' as const : 'ok' as const,
        status: c.status,
        suggestion: c.suggestion,
      })),
      ...extraChecks.map((c) => ({
        key: c.key,
        label: c.label,
        section: c.section,
        severity: c.severity,
        status: c.ok ? 'ok' as const : c.severity === 'critical' ? 'missing' as const : 'warn' as const,
      })),
    ];

    const criticalFailures = checklist.filter((c) => c.severity === 'critical' && c.status !== 'ok').map((c) => c.label);
    const warnings = checklist.filter((c) => c.severity === 'warning' && c.status !== 'ok').map((c) => c.label);

    const sections = [
      { key: 'info', label: 'Product Information', complete: !criticalFailures.some((f) => ['Product name', 'URL slug', 'Category', 'Brand', 'Duplicate slug'].includes(f)), score: 0 },
      { key: 'pricing', label: 'Pricing', complete: !criticalFailures.some((f) => ['Pricing', 'MRP', 'Base price'].includes(f)), score: 0 },
      { key: 'inventory', label: 'Inventory', complete: !criticalFailures.includes('Inventory'), score: 0 },
      { key: 'images', label: 'Images', complete: !criticalFailures.some((f) => f.includes('image')), score: 0 },
      { key: 'shipping', label: 'Shipping', complete: true, score: 0 },
      { key: 'seo', label: 'SEO', complete: !criticalFailures.includes('SEO metadata'), score: 0 },
      { key: 'ai', label: 'AI Content', complete: warnings.length < 5, score: 0 },
      { key: 'variants', label: 'Variants', complete: !criticalFailures.some((f) => ['Variants', 'Duplicate SKU', 'Duplicate barcode'].includes(f)), score: 0 },
    ].map((s) => {
      const items = checklist.filter((c) => c.section === s.label);
      const score = items.length ? Math.round((items.filter((i) => i.status === 'ok').length / items.length) * 100) : 100;
      return { ...s, score, complete: score >= 80 };
    });

    return {
      readinessScore: readiness.overallScore,
      publishBlocked: criticalFailures.length > 0 && !canOverride,
      canOverride,
      sections,
      checklist,
      criticalFailures,
      warnings,
    };
  }

  async validationDashboard(): Promise<ValidationDashboard> {
    // Fast SQL aggregation to avoid N+1 validate() calls
    const fastStats = await this.repo.fastReadinessDashboard();
    const total = await this.repo.listProductsForReadiness(1).then(async () => {
      const allRows = await this.repo.listProductsForReadiness(1000);
      return allRows.length;
    });

    // Evaluate a small sample for top issues detail
    const sampleRows = await this.repo.listProductsForReadiness(15);
    const issueCounts = new Map<string, number>();

    const BATCH = 5;
    for (let i = 0; i < sampleRows.length; i += BATCH) {
      const batch = sampleRows.slice(i, i + BATCH);
      await Promise.all(
        batch.map(async (row) => {
          if (row.status === 'archived') return;
          try {
            const v = await this.validate(row.id);
            for (const issue of [...v.criticalFailures, ...v.warnings]) {
              issueCounts.set(issue, (issueCounts.get(issue) ?? 0) + 1);
            }
          } catch {
            // best-effort
          }
        }),
      );
    }

    return {
      totalProducts: total,
      publishReady: fastStats.readyToPublish,
      blocked: fastStats.blocked,
      needsAttention: fastStats.needsImprovement,
      topIssues: [...issueCounts.entries()]
        .map(([label, count]) => ({ key: label, label, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 10),
    };
  }

  private sectionFor(key: string): string {
    const map: Record<string, string> = {
      name: 'Product Information', description: 'Product Information', category: 'Product Information', brand: 'Product Information', age: 'Product Information',
      pricing: 'Pricing', inventory: 'Inventory', images: 'Images', alt_text: 'Images', shipping: 'Shipping', seo: 'SEO',
      variants: 'Variants', specifications: 'AI Content', video: 'AI Content',
    };
    return map[key] ?? 'Product Information';
  }
}
