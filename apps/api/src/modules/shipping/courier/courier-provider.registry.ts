import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { AmazonShippingProvider } from './amazon/amazon-shipping.provider';
import { ShiprocketProvider } from './shiprocket.provider';
import { CourierSettingsService } from './courier-settings.service';
import type { ProviderKey, ProviderStatus, ShippingProvider } from './provider.types';

/**
 * The one list of couriers. Adding a courier means implementing
 * {@link ShippingProvider} and appending it here — rate comparison, booking
 * and tracking never name a courier.
 */
@Injectable()
export class CourierProviderRegistry {
  private readonly providers: ShippingProvider[];

  constructor(
    shiprocket: ShiprocketProvider,
    private readonly amazon: AmazonShippingProvider,
    private readonly settings: CourierSettingsService,
  ) {
    this.providers = [shiprocket, amazon];
  }

  all(): ShippingProvider[] {
    return this.providers;
  }

  get(key: string): ShippingProvider {
    const p = this.providers.find((x) => x.key === key);
    if (!p) throw new NotFoundException(`Unknown shipping provider "${key}".`);
    return p;
  }

  /** Amazon-only operations (label re-fetch) that are not part of the common contract. */
  get amazonProvider(): AmazonShippingProvider {
    return this.amazon;
  }

  async statuses(): Promise<ProviderStatus[]> {
    return Promise.all(this.providers.map((p) => p.describe()));
  }

  /** Providers allowed to quote and book right now. */
  static isUsable(s: ProviderStatus): boolean {
    return s.enabled && s.configured && (!s.requiresVerification || s.verified);
  }

  async usable(): Promise<ShippingProvider[]> {
    const out: ShippingProvider[] = [];
    for (const p of this.providers) {
      const s = await p.describe();
      if (CourierProviderRegistry.isUsable(s)) out.push(p);
    }
    return out;
  }

  /** Turning a new integration on is refused until a real API call has succeeded. */
  async setEnabled(key: string, enabled: boolean, adminId?: string) {
    const provider = this.get(key);
    const status = await provider.describe();
    if (enabled) {
      if (!status.configured) {
        throw new BadRequestException(`${status.displayName} is not configured: ${status.blockers.join(' ')}`);
      }
      if (status.requiresVerification && !status.verified) {
        throw new BadRequestException(
          `${status.displayName} has not been verified yet. Run "Test connection" with a probe PIN code first — a provider is never switched on until a real API call has succeeded.`,
        );
      }
    }
    if (key === 'shiprocket') await this.settings.setDisabled(key, !enabled, adminId);
    else await this.settings.setEnabled(key, enabled, adminId);
    return provider.describe();
  }
}
