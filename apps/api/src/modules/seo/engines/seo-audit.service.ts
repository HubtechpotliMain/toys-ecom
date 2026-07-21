import { Injectable } from '@nestjs/common';
import { SeoRepository } from '../seo.repository';

export interface AuditIssue {
  code: string;
  severity: 'critical' | 'warning' | 'info';
  message: string;
  field?: string;
}

export interface AuditResult {
  score: number;
  issues: AuditIssue[];
  breakdown: {
    title: number;
    description: number;
    schema: number;
    image: number;
    canonical: number;
    robots: number;
  };
}

@Injectable()
export class SeoAuditService {
  constructor(private readonly repo: SeoRepository) {}

  /** Run a full SEO audit against a raw entity's data */
  audit(data: {
    entityType: string;
    entityId: string;
    metaTitle?: string | null;
    metaDescription?: string | null;
    canonicalUrl?: string | null;
    ogImageUrl?: string | null;
    imageUrl?: string | null;
    schemaMarkup?: unknown;
    content?: string | null;
    slug?: string;
    robots?: string | null;
    images?: Array<{ url: string; alt?: string | null }>;
  }): AuditResult {
    const issues: AuditIssue[] = [];
    let titleScore = 100;
    let descScore = 100;
    let schemaScore = 100;
    let imageScore = 100;
    let canonicalScore = 100;
    let robotsScore = 100;

    // ── Title checks ──────────────────────────────────────────────────────────
    if (!data.metaTitle) {
      issues.push({ code: 'MISSING_META_TITLE', severity: 'critical', message: 'Meta title is missing', field: 'metaTitle' });
      titleScore = 0;
    } else {
      const tLen = data.metaTitle.length;
      if (tLen < 30) {
        issues.push({ code: 'META_TITLE_TOO_SHORT', severity: 'warning', message: `Meta title is ${tLen} chars (min 30)`, field: 'metaTitle' });
        titleScore -= 40;
      } else if (tLen > 60) {
        issues.push({ code: 'META_TITLE_TOO_LONG', severity: 'warning', message: `Meta title is ${tLen} chars (max 60)`, field: 'metaTitle' });
        titleScore -= 20;
      }
      if (data.metaTitle === data.metaDescription) {
        issues.push({ code: 'DUPLICATE_TITLE_DESC', severity: 'warning', message: 'Meta title and description are identical', field: 'metaTitle' });
        titleScore -= 30;
      }
    }

    // ── Description checks ────────────────────────────────────────────────────
    if (!data.metaDescription) {
      issues.push({ code: 'MISSING_META_DESCRIPTION', severity: 'critical', message: 'Meta description is missing', field: 'metaDescription' });
      descScore = 0;
    } else {
      const dLen = data.metaDescription.length;
      if (dLen < 70) {
        issues.push({ code: 'META_DESCRIPTION_TOO_SHORT', severity: 'warning', message: `Meta description is ${dLen} chars (min 70)`, field: 'metaDescription' });
        descScore -= 40;
      } else if (dLen > 160) {
        issues.push({ code: 'META_DESCRIPTION_TOO_LONG', severity: 'warning', message: `Meta description is ${dLen} chars (max 160)`, field: 'metaDescription' });
        descScore -= 20;
      }
    }

    // ── Schema checks ─────────────────────────────────────────────────────────
    if (!data.schemaMarkup) {
      issues.push({ code: 'MISSING_SCHEMA_MARKUP', severity: 'warning', message: 'No structured data (JSON-LD) found', field: 'schemaMarkup' });
      schemaScore -= 50;
    } else {
      try {
        const s = typeof data.schemaMarkup === 'string' ? JSON.parse(data.schemaMarkup) : data.schemaMarkup;
        if (!s['@type']) {
          issues.push({ code: 'INVALID_SCHEMA_TYPE', severity: 'warning', message: 'Schema is missing @type', field: 'schemaMarkup' });
          schemaScore -= 30;
        }
      } catch {
        issues.push({ code: 'INVALID_SCHEMA_JSON', severity: 'critical', message: 'Schema markup is not valid JSON', field: 'schemaMarkup' });
        schemaScore = 0;
      }
    }

    // ── Image checks ──────────────────────────────────────────────────────────
    const hasOgImage = !!(data.ogImageUrl ?? data.imageUrl);
    if (!hasOgImage) {
      issues.push({ code: 'MISSING_OG_IMAGE', severity: 'warning', message: 'No OG image or primary image found', field: 'ogImageUrl' });
      imageScore -= 50;
    }
    if (data.images?.length) {
      const missingAlt = data.images.filter((i) => !i.alt);
      if (missingAlt.length > 0) {
        issues.push({
          code: 'MISSING_IMAGE_ALT',
          severity: 'warning',
          message: `${missingAlt.length} image(s) missing alt text`,
          field: 'images',
        });
        imageScore -= Math.min(40, missingAlt.length * 10);
      }
    }

    // ── Canonical checks ──────────────────────────────────────────────────────
    if (!data.canonicalUrl && !data.slug) {
      issues.push({ code: 'MISSING_CANONICAL', severity: 'info', message: 'No explicit canonical URL set', field: 'canonicalUrl' });
      canonicalScore -= 20;
    }

    // ── Robots checks ─────────────────────────────────────────────────────────
    if (data.robots && data.robots.includes('noindex')) {
      issues.push({ code: 'NOINDEX_SET', severity: 'warning', message: 'Page is set to noindex — will not appear in search results', field: 'robots' });
      robotsScore -= 50;
    }

    // ── Content checks ────────────────────────────────────────────────────────
    if (data.content) {
      const wordCount = data.content.replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length;
      if (wordCount < 100) {
        issues.push({ code: 'THIN_CONTENT', severity: 'warning', message: `Content has only ${wordCount} words (recommended 300+)` });
        descScore -= 20;
      }
    }

    const score = Math.round(
      (Math.max(0, titleScore) * 0.25 +
        Math.max(0, descScore) * 0.20 +
        Math.max(0, schemaScore) * 0.20 +
        Math.max(0, imageScore) * 0.15 +
        Math.max(0, canonicalScore) * 0.10 +
        Math.max(0, robotsScore) * 0.10),
    );

    return {
      score,
      issues,
      breakdown: {
        title: Math.max(0, titleScore),
        description: Math.max(0, descScore),
        schema: Math.max(0, schemaScore),
        image: Math.max(0, imageScore),
        canonical: Math.max(0, canonicalScore),
        robots: Math.max(0, robotsScore),
      },
    };
  }

  async runAndSave(data: Parameters<SeoAuditService['audit']>[0]): Promise<AuditResult> {
    const result = this.audit(data);
    await this.repo.insertAudit({
      entityType: data.entityType,
      entityId: data.entityId,
      issues: result.issues,
      score: result.score,
    });
    await this.repo.upsertScore({
      entityType: data.entityType,
      entityId: data.entityId,
      titleScore: result.breakdown.title,
      descriptionScore: result.breakdown.description,
      schemaScore: result.breakdown.schema,
      imageScore: result.breakdown.image,
      linkScore: result.breakdown.canonical,
      contentScore: result.breakdown.robots,
      overallScore: result.score,
    });
    return result;
  }
}
