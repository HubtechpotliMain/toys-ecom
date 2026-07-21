import { Injectable, Optional } from '@nestjs/common';
import { SecurityRepository } from '../security.repository';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';
import { SecurityAlertDispatcherService } from './security-alert-dispatcher.service';

@Injectable()
export class ThreatEngineService {
  constructor(
    private readonly repo: SecurityRepository,
    private readonly audit: SecurityAuditGatewayService,
    @Optional() private readonly alerts?: SecurityAlertDispatcherService,
  ) {}

  async raise(input: {
    alertType: string;
    severity?: string;
    title: string;
    description?: string;
    source?: string;
    metadata?: Record<string, unknown>;
  }) {
    const severity = input.severity ?? 'medium';
    const [alert] = await this.repo.insertThreat({
      alertType: input.alertType,
      severity,
      title: input.title,
      description: input.description,
      source: input.source ?? 'security-platform',
      metadata: input.metadata,
    });
    await this.audit.record({
      eventType: 'threat_alert',
      severity,
      targetType: 'threat',
      targetId: alert?.id,
      payload: { alertType: input.alertType, title: input.title },
    });

    if (severity === 'high' || severity === 'critical') {
      void this.alerts?.dispatch({
        title: input.title,
        severity,
        description: input.description,
        source: input.source ?? 'security-platform',
        metadata: { alertType: input.alertType, ...(input.metadata ?? {}) },
      });
    }

    return alert;
  }

  list(status?: string) {
    return this.repo.listThreats({ status, limit: 100 });
  }

  acknowledge(id: string, adminId: string) {
    return this.repo.acknowledgeThreat(id, adminId);
  }

  async scanFailedLogins(threshold = 20) {
    const since = new Date(Date.now() - 60 * 60 * 1000);
    const counts = await this.repo.countEventsSince(since);
    const failures = counts.find((c) => c.eventType === 'login_failure');
    if (failures && failures.count >= threshold) {
      return this.raise({
        alertType: 'failed_login_spike',
        severity: 'high',
        title: `Elevated login failures (${failures.count}/hr)`,
        description: 'Possible credential stuffing or brute-force activity',
        metadata: { count: failures.count, windowHours: 1 },
      });
    }
    return null;
  }
}
