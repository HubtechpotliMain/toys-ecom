import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { SettingsService } from '../../settings/settings.service';

/**
 * `manual_shipping.enabled` in the existing feature_flags table (toggled by a
 * super admin through POST /admin/feature-flags, which drops the cache). Off
 * when the row is missing or unreadable: the feature ships dark and fails closed.
 */
export const MANUAL_SHIPPING_FLAG = 'manual_shipping.enabled';

@Injectable()
export class ManualShippingFlag {
  private readonly logger = new Logger(ManualShippingFlag.name);

  constructor(private readonly settings: SettingsService) {}

  async enabled(): Promise<boolean> {
    try {
      const flags = (await this.settings.getFeatureFlags()) as Array<{ key: string; isEnabled: boolean }>;
      return Array.isArray(flags) && flags.some((f) => f.key === MANUAL_SHIPPING_FLAG && f.isEnabled === true);
    } catch (err) {
      this.logger.warn(`MANUAL_SHIPPING_FLAG_UNREADABLE ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  }

  /** Every manual-shipping endpoint looks absent while the flag is off. */
  async assertEnabled(): Promise<void> {
    if (!(await this.enabled())) throw new NotFoundException('Not found');
  }
}
