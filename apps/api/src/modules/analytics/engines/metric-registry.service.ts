import { Injectable } from '@nestjs/common';
import { AnalyticsRepository } from '../analytics.repository';
import { ANALYTICS_EVENT_CATALOG } from '../analytics.constants';

/** Configuration-driven metric + event catalog registry */
@Injectable()
export class MetricRegistryService {
  constructor(private readonly repo: AnalyticsRepository) {}

  listCatalog() {
    return [...ANALYTICS_EVENT_CATALOG];
  }

  listMetrics() {
    return this.repo.listMetricDefinitions(true);
  }

  listDashboards() {
    return this.repo.listDashboardDefinitions(true);
  }

  getDashboard(slug: string) {
    return this.repo.getDashboardBySlug(slug);
  }
}
