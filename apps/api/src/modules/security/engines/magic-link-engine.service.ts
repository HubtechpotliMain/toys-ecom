import {
  Injectable,
  UnauthorizedException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { generateSecureToken, hashToken } from '@repo/utils';
import { createDatabase, magicLinkTokens } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';
import { AuthService } from '../../auth/auth.service';
import { AuthRepository } from '../../auth/auth.repository';
import { EmailService } from '../../auth/auth.helpers';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';
import type { SessionMeta } from '../../auth/auth-transport';

@Injectable()
export class MagicLinkEngineService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly config: AppConfigService,
    @Inject(forwardRef(() => AuthService)) private readonly auth: AuthService,
    private readonly authRepo: AuthRepository,
    private readonly email: EmailService,
    private readonly audit: SecurityAuditGatewayService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async requestLink(email: string, meta?: { ip?: string; userAgent?: string }) {
    const normalized = email.toLowerCase().trim();
    const token = generateSecureToken(32);
    const tokenHash = hashToken(token);
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000);
    await this.db.insert(magicLinkTokens).values({
      email: normalized,
      tokenHash,
      expiresAt,
      ipAddress: meta?.ip,
      userAgent: meta?.userAgent,
    });

    const link = `${this.config.webAppUrl}/auth/magic?token=${token}&email=${encodeURIComponent(normalized)}`;
    await this.email.sendMagicLinkEmail(normalized, link);

    await this.audit.record({
      eventType: 'login_success',
      severity: 'info',
      actorType: 'customer',
      ipAddress: meta?.ip,
      payload: { method: 'magic_link_requested', email: normalized },
    });

    return {
      sent: true,
      expiresInSeconds: 900,
      ...(this.config.isProduction ? {} : { debugLink: link }),
    };
  }

  async verifyLink(
    email: string,
    token: string,
    meta?: SessionMeta,
  ) {
    const normalized = email.toLowerCase().trim();
    const tokenHash = hashToken(token);
    const [row] = await this.db
      .select()
      .from(magicLinkTokens)
      .where(
        and(
          eq(magicLinkTokens.email, normalized),
          eq(magicLinkTokens.tokenHash, tokenHash),
          isNull(magicLinkTokens.usedAt),
          gt(magicLinkTokens.expiresAt, new Date()),
        ),
      )
      .limit(1);

    if (!row) throw new UnauthorizedException('Invalid or expired magic link');

    await this.db
      .update(magicLinkTokens)
      .set({ usedAt: new Date(), updatedAt: new Date() })
      .where(eq(magicLinkTokens.id, row.id));

    let [user] = await this.authRepo.findUserByEmail(normalized);
    if (!user) {
      const created = await this.auth.register(
        {
          email: normalized,
          password: generateSecureToken(24),
          firstName: 'Member',
          lastName: '',
        },
        meta ?? {},
      );
      [user] = await this.authRepo.findUserById(created.user.id);
    }
    if (!user) throw new UnauthorizedException('User not found');

    // Match verifyLoginOtp's default: a passwordless customer sign-in should
    // grant the same long-lived remembered session as OTP login, not the
    // base 7-day TTL — otherwise "sign in with a magic link" quietly gets a
    // shorter session than "sign in with OTP" for no product reason.
    const session = await this.auth.issueSessionForUser(user, meta ?? {}, true);
    await this.audit.record({
      eventType: 'login_success',
      severity: 'info',
      actorType: 'customer',
      actorId: user.id,
      ipAddress: meta?.ip,
      payload: { method: 'magic_link' },
    });
    return session;
  }
}
