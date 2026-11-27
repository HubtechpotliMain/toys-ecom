import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, courierProviderSettings } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import type { RoundingMode, WeightPolicy } from './package-engine';

export type CourierProviderSettingsRow = typeof courierProviderSettings.$inferSelect;

const ROUNDINGS: RoundingMode[] = ['CEIL_TO_SLAB', 'NEAREST_SLAB', 'NONE'];

/**
 * Non-secret operating settings per provider (enabled flag, weight policy, health).
 * Credentials never touch this table — they stay in the environment.
 */
@Injectable()
export class CourierSettingsService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  async get(provider: string): Promise<CourierProviderSettingsRow> {
    const [existing] = await this.db
      .select()
      .from(courierProviderSettings)
      .where(eq(courierProviderSettings.provider, provider))
      .limit(1);
    if (existing) return existing;
    await this.db.insert(courierProviderSettings).values({ provider }).onConflictDoNothing({ target: courierProviderSettings.provider });
    const [row] = await this.db.select().from(courierProviderSettings).where(eq(courierProviderSettings.provider, provider)).limit(1);
    if (!row) throw new Error(`Provider settings row for ${provider} could not be created.`);
    return row;
  }

  async isEnabled(provider: string): Promise<boolean> {
    return (await this.get(provider)).enabled;
  }

  /** An admin-entered divisor is treated as read from the courier's rate card. */
  async weightPolicy(provider: string, fallback: WeightPolicy): Promise<WeightPolicy> {
    const row = await this.get(provider);
    const hasOverride = row.volumetricDivisor || row.weightSlabGrams || row.weightRounding;
    if (!hasOverride) return fallback;
    return {
      volumetricDivisor: row.volumetricDivisor ?? fallback.volumetricDivisor,
      slabKg: row.weightSlabGrams ? row.weightSlabGrams / 1000 : fallback.slabKg,
      rounding: (ROUNDINGS as string[]).includes(row.weightRounding ?? '') ? (row.weightRounding as RoundingMode) : fallback.rounding,
      verified: true,
      source: 'Set by an admin in Shipping → Providers',
    };
  }

  async setEnabled(provider: string, enabled: boolean, adminId?: string) {
    await this.get(provider);
    const [row] = await this.db
      .update(courierProviderSettings)
      .set({ enabled, updatedBy: adminId ?? null, updatedAt: new Date() })
      .where(eq(courierProviderSettings.provider, provider))
      .returning();
    return row;
  }

  /**
   * Shiprocket is on by default (it was live before this panel), so an admin
   * "off" is stored as an explicit `disabled` flag rather than as enabled=false.
   */
  async setDisabled(provider: string, disabled: boolean, adminId?: string) {
    const current = await this.get(provider);
    const [row] = await this.db
      .update(courierProviderSettings)
      .set({
        settings: { ...(current.settings as Record<string, unknown>), disabled },
        updatedBy: adminId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(courierProviderSettings.provider, provider))
      .returning();
    return row;
  }

  async updatePolicy(
    provider: string,
    patch: { volumetricDivisor?: number | null; weightSlabGrams?: number | null; weightRounding?: string | null },
    adminId?: string,
  ) {
    const { volumetricDivisor, weightSlabGrams, weightRounding } = patch;
    if (volumetricDivisor != null && (!Number.isInteger(volumetricDivisor) || volumetricDivisor < 1000 || volumetricDivisor > 10000)) {
      throw new BadRequestException('Volumetric divisor must be a whole number between 1000 and 10000.');
    }
    if (weightSlabGrams != null && (!Number.isInteger(weightSlabGrams) || weightSlabGrams < 1 || weightSlabGrams > 5000)) {
      throw new BadRequestException('Weight slab must be a whole number of grams between 1 and 5000.');
    }
    if (weightRounding != null && !(ROUNDINGS as string[]).includes(weightRounding)) {
      throw new BadRequestException(`Rounding must be one of ${ROUNDINGS.join(', ')}.`);
    }
    await this.get(provider);
    const [row] = await this.db
      .update(courierProviderSettings)
      .set({
        volumetricDivisor: volumetricDivisor ?? null,
        weightSlabGrams: weightSlabGrams ?? null,
        weightRounding: weightRounding ?? null,
        updatedBy: adminId ?? null,
        updatedAt: new Date(),
      })
      .where(eq(courierProviderSettings.provider, provider))
      .returning();
    return row;
  }

  /** Replaces the provider's settings jsonb. Callers validate the shape (e.g. ManualPartnersService). */
  async updateSettings(provider: string, settings: Record<string, unknown>, adminId?: string) {
    await this.get(provider);
    const [row] = await this.db
      .update(courierProviderSettings)
      .set({ settings, updatedBy: adminId ?? null, updatedAt: new Date() })
      .where(eq(courierProviderSettings.provider, provider))
      .returning();
    return row;
  }

  /** Called after a real successful API round-trip — the only path that sets `verified`. */
  async recordSuccess(provider: string, environment: 'sandbox' | 'production', opts: { verify?: boolean } = {}) {
    await this.get(provider);
    const now = new Date();
    await this.db
      .update(courierProviderSettings)
      .set({
        lastSuccessAt: now,
        lastError: null,
        ...(opts.verify ? { lastVerifiedAt: now, verifiedEnvironment: environment } : {}),
        updatedAt: now,
      })
      .where(eq(courierProviderSettings.provider, provider));
  }

  async recordFailure(provider: string, message: string) {
    await this.get(provider);
    const now = new Date();
    await this.db
      .update(courierProviderSettings)
      .set({ lastErrorAt: now, lastError: message.slice(0, 500), updatedAt: now })
      .where(eq(courierProviderSettings.provider, provider));
  }
}
