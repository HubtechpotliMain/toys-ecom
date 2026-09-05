import { BadRequestException, Inject, Injectable, Logger } from '@nestjs/common';
import { and, eq, isNull, ne } from 'drizzle-orm';
import { createDatabase, deviceTokens } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

export interface RegisterDeviceInput {
  expoPushToken: string;
  platform: 'ios' | 'android';
  deviceId?: string;
  appVersion?: string;
  locale?: string;
}

/** Expo push tokens look like `ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]` (or the legacy `ExpoPushToken[...]`). */
const EXPO_TOKEN_RE = /^Expo(?:nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/;

export function isExpoPushToken(value: string): boolean {
  return EXPO_TOKEN_RE.test(value);
}

/**
 * Push delivery targets (docs/mobile/01-mobile-architecture.md §10).
 *
 * A token is bound to whichever user registered it last. Registering an
 * already-known token for a different user re-binds it — the phone changed
 * hands or the account was switched, and the previous owner must stop
 * receiving this device's pushes. Revocation is soft so Expo receipts can
 * still be audited against the row.
 */
@Injectable()
export class DeviceTokensService {
  private readonly logger = new Logger(DeviceTokensService.name);

  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  async register(userId: string, input: RegisterDeviceInput) {
    if (!isExpoPushToken(input.expoPushToken)) {
      throw new BadRequestException('Invalid push token');
    }
    const now = new Date();
    const [row] = await this.db
      .insert(deviceTokens)
      .values({
        userId,
        expoPushToken: input.expoPushToken,
        platform: input.platform,
        deviceId: input.deviceId ?? null,
        appVersion: input.appVersion ?? null,
        locale: input.locale ?? null,
        lastSeenAt: now,
        revokedAt: null,
        lastError: null,
      })
      .onConflictDoUpdate({
        target: deviceTokens.expoPushToken,
        set: {
          userId,
          platform: input.platform,
          deviceId: input.deviceId ?? null,
          appVersion: input.appVersion ?? null,
          locale: input.locale ?? null,
          lastSeenAt: now,
          revokedAt: null,
          lastError: null,
          updatedAt: now,
        },
      })
      .returning({ id: deviceTokens.id });

    // A device that was previously registered under a different token (Expo
    // rotated it) should not keep the stale one alive.
    if (input.deviceId) {
      await this.db
        .update(deviceTokens)
        .set({ revokedAt: now, lastError: 'superseded', updatedAt: now })
        .where(
          and(
            eq(deviceTokens.deviceId, input.deviceId),
            ne(deviceTokens.expoPushToken, input.expoPushToken),
            isNull(deviceTokens.revokedAt),
          ),
        );
    }
    return { id: row?.id ?? null };
  }

  /** Only the owner may unregister a token; a foreign token is a silent no-op. */
  async unregister(userId: string, expoPushToken: string) {
    if (!isExpoPushToken(expoPushToken)) return { revoked: false };
    const now = new Date();
    const rows = await this.db
      .update(deviceTokens)
      .set({ revokedAt: now, lastError: 'unregistered', updatedAt: now })
      .where(
        and(
          eq(deviceTokens.expoPushToken, expoPushToken),
          eq(deviceTokens.userId, userId),
          isNull(deviceTokens.revokedAt),
        ),
      )
      .returning({ id: deviceTokens.id });
    return { revoked: rows.length > 0 };
  }

  async revokeAllForUser(userId: string, reason: string) {
    const now = new Date();
    await this.db
      .update(deviceTokens)
      .set({ revokedAt: now, lastError: reason, updatedAt: now })
      .where(and(eq(deviceTokens.userId, userId), isNull(deviceTokens.revokedAt)));
  }

  /** Called from Expo receipts: the token is dead, stop trying. */
  async revokeToken(expoPushToken: string, reason: string) {
    const now = new Date();
    await this.db
      .update(deviceTokens)
      .set({ revokedAt: now, lastError: reason, updatedAt: now })
      .where(and(eq(deviceTokens.expoPushToken, expoPushToken), isNull(deviceTokens.revokedAt)));
  }

  listActiveForUser(userId: string) {
    return this.db
      .select({
        id: deviceTokens.id,
        expoPushToken: deviceTokens.expoPushToken,
        platform: deviceTokens.platform,
      })
      .from(deviceTokens)
      .where(and(eq(deviceTokens.userId, userId), isNull(deviceTokens.revokedAt)));
  }

  async touch(expoPushToken: string) {
    await this.db
      .update(deviceTokens)
      .set({ lastSeenAt: new Date() })
      .where(eq(deviceTokens.expoPushToken, expoPushToken));
  }
}
