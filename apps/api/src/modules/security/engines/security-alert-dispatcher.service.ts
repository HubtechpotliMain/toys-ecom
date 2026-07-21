import { Injectable, Inject, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, securityAlertChannels } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';
import { SecretsVaultService } from './secrets-vault.service';

const SEVERITY_RANK: Record<string, number> = {
  info: 0,
  low: 1,
  medium: 2,
  high: 3,
  critical: 4,
};

@Injectable()
export class SecurityAlertDispatcherService {
  private readonly logger = new Logger(SecurityAlertDispatcherService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly config: AppConfigService,
    private readonly secrets: SecretsVaultService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  listChannels() {
    return this.db.select().from(securityAlertChannels);
  }

  async upsertChannel(data: {
    name: string;
    channelType: string;
    config?: Record<string, unknown>;
    minSeverity?: string;
    isActive?: boolean;
  }) {
    const existing = await this.db
      .select()
      .from(securityAlertChannels)
      .where(eq(securityAlertChannels.name, data.name))
      .limit(1);
    if (existing[0]) {
      return this.db
        .update(securityAlertChannels)
        .set({
          channelType: data.channelType,
          config: data.config ?? existing[0].config,
          minSeverity: data.minSeverity ?? existing[0].minSeverity,
          isActive: data.isActive ?? existing[0].isActive,
          updatedAt: new Date(),
        })
        .where(eq(securityAlertChannels.name, data.name))
        .returning();
    }
    return this.db.insert(securityAlertChannels).values({
      name: data.name,
      channelType: data.channelType,
      config: data.config ?? {},
      minSeverity: data.minSeverity ?? 'high',
      isActive: data.isActive ?? false,
    }).returning();
  }

  async dispatch(alert: {
    title: string;
    severity: string;
    description?: string;
    source?: string;
    metadata?: Record<string, unknown>;
  }) {
    const channels = await this.db
      .select()
      .from(securityAlertChannels)
      .where(eq(securityAlertChannels.isActive, true));

    const results: Array<{ channel: string; ok: boolean; error?: string }> = [];
    const severityRank = SEVERITY_RANK[alert.severity] ?? 2;

    for (const channel of channels) {
      const minRank = SEVERITY_RANK[channel.minSeverity] ?? 3;
      if (severityRank < minRank) continue;

      try {
        if (channel.channelType === 'slack') {
          await this.sendSlack(channel.config as Record<string, unknown>, alert);
        } else if (channel.channelType === 'webhook') {
          await this.sendWebhook(channel.config as Record<string, unknown>, alert);
        }
        results.push({ channel: channel.name, ok: true });
      } catch (err) {
        this.logger.warn(`Alert channel ${channel.name} failed: ${(err as Error).message}`);
        results.push({ channel: channel.name, ok: false, error: (err as Error).message });
      }
    }

    return { dispatched: results.length, results };
  }

  private async resolveUrl(config: Record<string, unknown>, envKey: string, envValue?: string | null) {
    if (typeof config.webhookUrl === 'string') return config.webhookUrl;
    if (typeof config.url === 'string') return config.url;
    const vaultKey = typeof config.vaultKey === 'string' ? config.vaultKey : null;
    if (vaultKey) {
      const fromVault = await this.secrets.getOrEnv(vaultKey, envValue);
      if (fromVault) return fromVault;
    }
    const urlEnv = (config.webhookUrlEnv ?? config.urlEnv ?? envKey) as string;
    if (urlEnv === 'SECURITY_SLACK_WEBHOOK_URL') return this.config.securityAlerts.slackWebhookUrl;
    if (urlEnv === 'SECURITY_ALERT_WEBHOOK_URL') return this.config.securityAlerts.webhookUrl;
    return envValue ?? null;
  }

  private async sendSlack(config: Record<string, unknown>, alert: {
    title: string;
    severity: string;
    description?: string;
    source?: string;
    metadata?: Record<string, unknown>;
  }) {
    const url = await this.resolveUrl(
      config,
      'SECURITY_SLACK_WEBHOOK_URL',
      this.config.securityAlerts.slackWebhookUrl,
    );
    if (!url) throw new Error('Slack webhook URL not configured');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: `[${alert.severity.toUpperCase()}] ${alert.title}`,
        blocks: [
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*${alert.title}*\nSeverity: \`${alert.severity}\`\n${alert.description ?? ''}`,
            },
          },
        ],
      }),
    });
    if (!res.ok) throw new Error(`Slack HTTP ${res.status}`);
  }

  private async sendWebhook(config: Record<string, unknown>, alert: {
    title: string;
    severity: string;
    description?: string;
    source?: string;
    metadata?: Record<string, unknown>;
  }) {
    const url = await this.resolveUrl(
      config,
      'SECURITY_ALERT_WEBHOOK_URL',
      this.config.securityAlerts.webhookUrl,
    );
    if (!url) throw new Error('Alert webhook URL not configured');
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'security_alert',
        ...alert,
        sentAt: new Date().toISOString(),
      }),
    });
    if (!res.ok) throw new Error(`Webhook HTTP ${res.status}`);
  }
}
