import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, featureFlags, settings } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class SettingsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listSettings(publicOnly = false) {
    return publicOnly
      ? this.db.select().from(settings).where(eq(settings.isPublic, true))
      : this.db.select().from(settings);
  }
  findSetting(key: string) { return this.db.select().from(settings).where(eq(settings.key, key)).limit(1); }
  upsertSetting(d: typeof settings.$inferInsert) {
    return this.db
      .insert(settings)
      .values(d)
      .onConflictDoUpdate({
        target: settings.key,
        set: {
          value: d.value,
          type: d.type,
          description: d.description,
          isPublic: d.isPublic,
          updatedAt: new Date(),
        },
      })
      .returning();
  }
  listFlags() { return this.db.select().from(featureFlags); }
  findFlag(key: string) { return this.db.select().from(featureFlags).where(eq(featureFlags.key, key)).limit(1); }
  upsertFlag(d: typeof featureFlags.$inferInsert) { return this.db.insert(featureFlags).values(d).onConflictDoUpdate({ target: featureFlags.key, set: { isEnabled: d.isEnabled, config: d.config, updatedAt: new Date() } }).returning(); }
}
