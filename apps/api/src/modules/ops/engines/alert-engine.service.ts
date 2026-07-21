import { Injectable } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { OpsRepository } from '../ops.repository';
import { ALERT_KEYS } from '../ops.constants';

@Injectable()
export class AlertEngineService {
  constructor(private readonly repo: OpsRepository) {}

  list(opts?: Parameters<OpsRepository['listAlerts']>[0]) {
    return this.repo.listAlerts(opts);
  }

  async fire(input: {
    alertKey: string;
    title?: string;
    severity?: string;
    service?: string;
    environment?: string;
    message?: string;
    metadata?: Record<string, unknown>;
  }) {
    const alertKey = ALERT_KEYS.includes(input.alertKey as never)
      ? input.alertKey
      : input.alertKey;
    const fingerprint = createHash('sha1')
      .update(`${alertKey}:${input.service ?? ''}:${input.environment ?? ''}`)
      .digest('hex')
      .slice(0, 16);
    const title =
      input.title ??
      alertKey
        .split('_')
        .map((w) => w[0]?.toUpperCase() + w.slice(1))
        .join(' ');

    // Optional webhook fan-out
    const webhook = process.env.OPS_ALERT_WEBHOOK_URL || process.env.SECURITY_ALERT_WEBHOOK_URL;
    if (webhook) {
      try {
        await fetch(webhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: `[${input.severity ?? 'warning'}] ${title}: ${input.message ?? ''}`,
            alertKey,
            service: input.service,
            environment: input.environment,
          }),
        });
      } catch {
        /* non-blocking */
      }
    }

    const [row] = await this.repo.createAlert({
      alertKey,
      title,
      severity: input.severity ?? 'warning',
      service: input.service,
      environment: input.environment,
      message: input.message,
      fingerprint,
      metadata: input.metadata,
    });
    return row;
  }

  resolve(id: string) {
    return this.repo.resolveAlert(id);
  }

  catalog() {
    return ALERT_KEYS.map((key) => ({
      key,
      description: key.replace(/_/g, ' '),
    }));
  }
}
