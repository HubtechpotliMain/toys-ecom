import { Injectable } from '@nestjs/common';
import { QualityRepository } from '../quality.repository';
import { TestRegistryEngineService } from './test-registry-engine.service';
import { E2E_JOURNEYS, VISUAL_PAGES } from '../quality.constants';

/**
 * Accessibility + visual regression report ingestion (Playwright / axe / Lighthouse CI).
 */
@Injectable()
export class AccessibilityEngineService {
  constructor(
    private readonly registry: TestRegistryEngineService,
    private readonly repo: QualityRepository,
  ) {}

  journeys() {
    return E2E_JOURNEYS;
  }

  visualPages() {
    return VISUAL_PAGES;
  }

  async ingestA11yReport(input: {
    score: number;
    violations?: Array<{ id: string; impact?: string; description?: string }>;
    page?: string;
    commitSha?: string;
    branch?: string;
  }) {
    const failed = (input.violations ?? []).filter(
      (v) => v.impact === 'critical' || v.impact === 'serious',
    ).length;
    const passed = failed === 0 && input.score >= 90 ? 1 : 0;

    const result = await this.registry.ingestCiResult({
      suiteSlug: 'a11y',
      suiteType: 'accessibility',
      passed,
      failed: failed > 0 || input.score < 90 ? 1 : 0,
      commitSha: input.commitSha,
      branch: input.branch,
      report: {
        score: input.score,
        page: input.page,
        violations: input.violations ?? [],
        title: failed ? `A11y violations on ${input.page ?? 'page'}` : undefined,
      },
    });

    if (failed > 0) {
      await this.repo.createDefect({
        title: `Accessibility: ${failed} serious/critical on ${input.page ?? 'unknown'}`,
        severity: 'high',
        module: 'web',
        source: 'accessibility',
        linkedTestSlug: 'a11y',
        metadata: { score: input.score, violations: input.violations },
      });
    }

    return result;
  }

  async ingestVisualReport(input: {
    page: string;
    changed: boolean;
    diffPct?: number;
    commitSha?: string;
    branch?: string;
  }) {
    return this.registry.ingestCiResult({
      suiteSlug: 'visual-regression',
      suiteType: 'visual',
      passed: input.changed ? 0 : 1,
      failed: input.changed ? 1 : 0,
      commitSha: input.commitSha,
      branch: input.branch,
      report: {
        page: input.page,
        changed: input.changed,
        diffPct: input.diffPct,
        title: input.changed ? `Visual regression: ${input.page}` : undefined,
      },
    });
  }

  async ingestLighthouse(input: {
    url: string;
    performance: number;
    accessibility: number;
    bestPractices: number;
    seo: number;
    lcpMs?: number;
    commitSha?: string;
  }) {
    const budgetsOk =
      input.performance >= 70 &&
      input.accessibility >= 90 &&
      (input.lcpMs == null || input.lcpMs <= 2500);

    return this.registry.ingestCiResult({
      suiteSlug: 'performance',
      suiteType: 'performance',
      passed: budgetsOk ? 1 : 0,
      failed: budgetsOk ? 0 : 1,
      commitSha: input.commitSha,
      report: { ...input, title: budgetsOk ? undefined : `Lighthouse regression: ${input.url}` },
    });
  }
}
