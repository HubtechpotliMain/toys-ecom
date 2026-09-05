import { Injectable } from '@nestjs/common';
import { SettingsRepository } from './settings.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';
import { AppConfigService } from '../../config/config.service';

@Injectable()
export class SettingsService {
  constructor(
    private readonly repo: SettingsRepository,
    private readonly redis: RedisService,
    private readonly config: AppConfigService,
  ) {}

  /**
   * Public settings map plus the mobile version gate. The gate comes from the
   * environment (not the settings table) so an operator can force an update
   * with a redeploy even if the admin panel is unavailable.
   */
  async getPublicSettings(): Promise<Record<string, unknown>> {
    const cached = await this.redis.getJson<Record<string, unknown>>('settings:public');
    if (cached) return { ...cached, mobile: this.config.mobile };
    const rows = await this.repo.listSettings(true);
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    await this.redis.setJson('settings:public', map, CACHE_TTL.LONG);
    return { ...map, mobile: this.config.mobile };
  }

  listSettings() { return this.repo.listSettings(); }

  async getSettingValue(key: string): Promise<string | null> {
    const [row] = await this.repo.findSetting(key);
    return row?.value ?? null;
  }

  async upsertSetting(data: Record<string, unknown>) {
    const row = await this.repo.upsertSetting(data as never);
    await this.redis.del('settings:public');
    return row;
  }

  async getFeatureFlags() {
    const cached = await this.redis.getJson('feature-flags');
    if (cached) return cached;
    const flags = await this.repo.listFlags();
    await this.redis.setJson('feature-flags', flags, CACHE_TTL.MEDIUM);
    return flags;
  }

  async upsertFlag(data: Record<string, unknown>) {
    const row = await this.repo.upsertFlag(data as never);
    // getFeatureFlags caches for CACHE_TTL.MEDIUM and this had no invalidation
    // at all, so a flag flipped to switch off a broken feature stayed inactive
    // for up to five minutes — which is most of an incident.
    await this.redis.del('feature-flags');
    return row;
  }
}
