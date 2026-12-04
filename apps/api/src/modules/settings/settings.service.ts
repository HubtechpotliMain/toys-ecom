import { BadRequestException, Injectable } from '@nestjs/common';
import { BUSINESS_IDENTITY } from '@repo/types';
import { SettingsRepository } from './settings.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';
import { AppConfigService } from '../../config/config.service';
import { flagValue, type RolloutFlag } from '../../common/utils/feature-flags';

/**
 * Settings rows owned by a dedicated, permission-checked endpoint. The generic
 * settings endpoints can neither write them nor serve them publicly.
 */
const RESERVED_SETTING_KEYS = new Set(['ai.provider_selection']);

/**
 * Seller identity keys served from the code-defined BusinessIdentity, so a
 * stale row left in the settings table can never reach a client.
 */
function businessIdentitySettings(): Record<string, string> {
  return {
    gstin: BUSINESS_IDENTITY.gstin,
    company_legal_name: BUSINESS_IDENTITY.legalName,
    company_address: BUSINESS_IDENTITY.registeredAddress,
    company_state: BUSINESS_IDENTITY.stateName,
    company_state_code: BUSINESS_IDENTITY.stateCode,
  };
}

/** Rollout flags the storefront acts on itself. Search flags are decided inside the API and are not listed. */
const STOREFRONT_FLAGS = ['PLP_CONTINUOUS_SCROLL', 'HOME_FEED_ENABLED'] as const satisfies readonly RolloutFlag[];

/**
 * Current value of each storefront flag: `on`, `off`, or a percentage. Read
 * from the environment on every call (never cached with the settings rows),
 * so changing one and restarting the API reaches shoppers as soon as the
 * storefront's 60-second copy of these settings expires. No rebuild needed.
 */
export function storefrontFlags(env: Record<string, string | undefined> = process.env): Record<string, 'on' | 'off' | number> {
  return Object.fromEntries(STOREFRONT_FLAGS.map((flag) => [flag, flagValue(flag, env)]));
}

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
    if (cached) return { ...cached, ...businessIdentitySettings(), mobile: this.config.mobile, flags: storefrontFlags() };
    const rows = await this.repo.listSettings(true);
    const map = Object.fromEntries(rows.filter((r) => !RESERVED_SETTING_KEYS.has(r.key)).map((r) => [r.key, r.value]));
    await this.redis.setJson('settings:public', map, CACHE_TTL.LONG);
    return { ...map, ...businessIdentitySettings(), mobile: this.config.mobile, flags: storefrontFlags() };
  }

  async listSettings() {
    return (await this.repo.listSettings()).filter((r) => !RESERVED_SETTING_KEYS.has(r.key));
  }

  async getSettingValue(key: string): Promise<string | null> {
    const [row] = await this.repo.findSetting(key);
    return row?.value ?? null;
  }

  async upsertSetting(data: Record<string, unknown>) {
    if (typeof data.key === 'string' && RESERVED_SETTING_KEYS.has(data.key)) {
      throw new BadRequestException('This setting is managed on the AI Settings page.');
    }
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
