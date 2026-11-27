import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { manualPartnersSchema, type ManualPartner } from '@repo/types';
import { CourierSettingsService } from '../courier/courier-settings.service';
import { MANUAL_PROVIDER } from '../courier/manual-provider';

/**
 * Partners we book by hand on. No panel or tracking URL is seeded: a tracking
 * template goes in only after someone has checked it opens a real tracking
 * page, so until an admin fills one in, staff paste the tracking link per
 * booking (or the customer simply sees the AWB).
 */
export const DEFAULT_MANUAL_PARTNERS: ManualPartner[] = [
  ['amazon_shipping', 'Amazon Shipping'],
  ['delhivery', 'Delhivery'],
  ['dtdc', 'DTDC'],
  ['blue_dart', 'Blue Dart'],
  ['ekart', 'Ekart'],
  ['xpressbees', 'XpressBees'],
  ['shadowfax', 'Shadowfax'],
  ['india_post', 'India Post'],
  ['other', 'Other'],
].map(([key, displayName]) => ({ key: key!, displayName: displayName!, panelUrl: null, trackingUrlTemplate: null, awbHint: null, active: true }));

/**
 * The admin-editable partner registry, stored in courier_provider_settings
 * (provider = 'manual', settings.partners) and validated with zod on every
 * read and write, so a hand-edited row can never feed a bad URL to a customer.
 */
@Injectable()
export class ManualPartnersService {
  private readonly logger = new Logger(ManualPartnersService.name);

  constructor(private readonly settings: CourierSettingsService) {}

  async list(): Promise<ManualPartner[]> {
    const row = await this.settings.get(MANUAL_PROVIDER);
    const raw = (row.settings as { partners?: unknown } | null)?.partners;
    if (raw === undefined) return DEFAULT_MANUAL_PARTNERS;
    const parsed = manualPartnersSchema.safeParse(raw);
    if (!parsed.success) {
      this.logger.error(`MANUAL_PARTNERS_INVALID ${parsed.error.issues.map((i) => i.message).join('; ')}`);
      return DEFAULT_MANUAL_PARTNERS;
    }
    return parsed.data;
  }

  async get(key: string): Promise<ManualPartner | null> {
    return (await this.list()).find((p) => p.key === key) ?? null;
  }

  async replace(partners: unknown, adminId: string): Promise<ManualPartner[]> {
    const parsed = manualPartnersSchema.safeParse(partners);
    if (!parsed.success) {
      throw new BadRequestException({
        code: 'INVALID_PARTNERS',
        message: parsed.error.issues.map((i) => `${i.path.join('.') || 'partners'}: ${i.message}`).join('; '),
      });
    }
    const row = await this.settings.get(MANUAL_PROVIDER);
    const settings = { ...((row.settings as Record<string, unknown> | null) ?? {}), partners: parsed.data };
    await this.settings.updateSettings(MANUAL_PROVIDER, settings, adminId);
    this.logger.log(`MANUAL_PARTNERS_UPDATED admin=${adminId} count=${parsed.data.length}`);
    return parsed.data;
  }
}
