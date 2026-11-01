import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  OnModuleInit,
  Optional,
  ServiceUnavailableException,
  UnauthorizedException,
  forwardRef,
} from '@nestjs/common';
import { hashSync, compareSync } from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { hashToken } from '@repo/utils';
import type {
  ChangePasswordInput,
  ForgotPasswordInput,
  LoginInput,
  OtpSendInput,
  OtpVerifyInput,
  RegisterInput,
  ResetPasswordInput,
} from './auth.dto';
import { AuthRepository } from './auth.repository';
import { EmailService, SmsService, TokenService, DEFAULT_CUSTOMER_ROLE } from './auth.helpers';
import { RedisService } from '../../redis/redis.module';
import { QueueService } from '../../queue/queue.module';
import {
  LOCKOUT_DURATION_MS,
  MAX_LOGIN_ATTEMPTS,
  QUEUE_NAMES,
  REFRESH_TTL_MS,
  REFRESH_TTL_REMEMBER_MS,
  REFRESH_ROTATION_GRACE_MS,
} from '../../common/constants';
import { softModuleInit } from '../../common/utils/soft-module-init';
import { LoyaltyService } from '../loyalty/loyalty.service';
import { UsersRepository } from '../users/users.repository';
import { OrderNotificationService } from '../notifications/order-notification.service';
import { MarketingEventPublisher } from '../marketing/events/marketing-event.publisher';
import { SecurityAuditGatewayService } from '../security/engines/security-audit-gateway.service';
import { FraudEngineService } from '../security/engines/fraud-engine.service';
import { BotProtectionService } from '../security/engines/bot-protection.service';
import { DeviceTokensService } from '../notifications/device-tokens.service';
import { toIndianE164, validatePhone, type PhoneValidationResult } from './helpers/phone-normalizer';
import { maskPhone } from './helpers/phone-normalizer';
import { MAX_OTP_ATTEMPTS } from '../../common/constants';
import type { AuthTransport, SessionMeta } from './auth-transport';

@Injectable()
export class AuthService implements OnModuleInit {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly repo: AuthRepository,
    private readonly tokens: TokenService,
    private readonly email: EmailService,
    private readonly sms: SmsService,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
    private readonly loyalty: LoyaltyService,
    private readonly usersRepo: UsersRepository,
    private readonly orderNotifications: OrderNotificationService,
    private readonly marketingEvents: MarketingEventPublisher,
    @Optional()
    @Inject(forwardRef(() => SecurityAuditGatewayService))
    private readonly securityAudit?: SecurityAuditGatewayService,
    @Optional()
    @Inject(forwardRef(() => FraudEngineService))
    private readonly fraud?: FraudEngineService,
    @Optional()
    @Inject(forwardRef(() => BotProtectionService))
    private readonly bot?: BotProtectionService,
    @Optional()
    @Inject(forwardRef(() => DeviceTokensService))
    private readonly deviceTokens?: DeviceTokensService,
  ) {}

  async onModuleInit() {
    await softModuleInit(this.logger, 'AuthService email worker', () => {
      this.queue.registerWorker(QUEUE_NAMES.EMAIL, async (job) => {
        await this.email.processEmailJob(job.name, job.data as Record<string, string>);
      });
    });
  }

  private isLocked(lockedUntil: Date | null | undefined) {
    return lockedUntil != null && lockedUntil > new Date();
  }

  private getRefreshTtlMs(rememberMe?: boolean) {
    return rememberMe ? REFRESH_TTL_REMEMBER_MS : REFRESH_TTL_MS;
  }

  /**
   * The transport a session is issued for is fixed here and never changes:
   * `bearer` sessions get their refresh token in the JSON body only and no
   * cookie is ever set for them; `cookie` sessions behave exactly as before.
   * Rotation keeps the original session row, so the transport carries over.
   */
  private async issueSession(
    user: { id: string; email: string | null; roleId: string },
    meta: SessionMeta,
    rememberMe?: boolean,
    existingSessionId?: string,
  ) {
    const [userRole] = await this.repo.findRoleById(user.roleId);
    const roleName = userRole?.name ?? DEFAULT_CUSTOMER_ROLE;
    const issued = await this.tokens.issueUserTokens({
      id: user.id,
      email: user.email,
      role: roleName,
    });
    const refreshExpiry = new Date(Date.now() + this.getRefreshTtlMs(rememberMe));
    const [rt] = await this.repo.createRefreshToken({
      userId: user.id,
      tokenHash: issued.refreshTokenHash,
      expiresAt: refreshExpiry,
    });
    let transport: AuthTransport = meta.transport ?? 'cookie';
    if (existingSessionId) {
      await this.repo.touchSession(existingSessionId, {
        refreshTokenId: rt!.id,
        expiresAt: refreshExpiry,
      });
      const [existing] = await this.repo.findSessionById(existingSessionId);
      transport = (existing?.transport as AuthTransport | undefined) ?? transport;
    } else {
      await this.repo.createSession({
        userId: user.id,
        refreshTokenId: rt!.id,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        deviceFingerprint: meta.deviceFingerprint,
        expiresAt: refreshExpiry,
        transport,
        clientPlatform: meta.platform ?? null,
        appVersion: meta.appVersion ?? null,
      });
    }
    // Only a real sign-in updates lastLoginAt — a silent rotation is not a login.
    if (!existingSessionId) {
      await this.repo.updateUser(user.id, { lastLoginAt: new Date() });
    }
    if (meta.userAgent || meta.ip) {
      await this.repo.upsertDeviceHistory({
        userId: user.id,
        deviceName: meta.userAgent?.slice(0, 255),
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        lastSeenAt: new Date(),
      });
    }
    return {
      roleName,
      transport,
      tokens: {
        accessToken: issued.accessToken,
        refreshToken: issued.refreshToken,
        expiresIn: issued.expiresIn,
      },
      refreshTtlMs: this.getRefreshTtlMs(rememberMe),
    };
  }

  /** Public session issuance for OAuth / magic-link (no password). */
  async issueSessionForUser(
    user: { id: string; email: string | null; roleId: string; firstName?: string | null; lastName?: string | null },
    meta: SessionMeta = {},
    rememberMe?: boolean,
  ) {
    const session = await this.issueSession(user, meta, rememberMe);
    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName ?? null,
        lastName: user.lastName ?? null,
        role: session.roleName,
      },
      tokens: session.tokens,
      refreshTtlMs: session.refreshTtlMs,
      transport: session.transport,
    };
  }

  async register(input: RegisterInput, meta: SessionMeta) {
    const phoneResult = validatePhone(input.phone ?? '');
    const normalizedPhone = phoneResult.valid ? phoneResult.normalized : null;
    if (!normalizedPhone && !input.email) {
      throw new BadRequestException('Phone number is required for registration');
    }

    if (input.email) {
      const existing = await this.repo.findUserByEmail(input.email.toLowerCase().trim());
      if (existing.length) throw new ConflictException('Email already registered');
    }
    if (normalizedPhone) {
      const existing = await this.usersRepo.findLiveUsersByPhone(normalizedPhone);
      if (existing.length) throw new ConflictException('Phone number already registered');
    }

    const [role] = await this.repo.findRoleByName(DEFAULT_CUSTOMER_ROLE);
    if (!role) throw new BadRequestException('Default role not configured');

    const passwordHash = input.password ? hashSync(input.password, 12) : null;
    const [user] = await this.repo.createUser({
      email: input.email?.toLowerCase().trim() ?? null,
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: normalizedPhone,
      phoneVerifiedAt: normalizedPhone ? new Date() : null,
      roleId: role.id,
      status: 'active',
      passwordChangedAt: new Date(),
    });

    await this.loyalty.ensureAccount(user!.id);
    await this.usersRepo.createPreferences({ userId: user!.id });

    const rawToken = randomUUID();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 86400000);
    await this.repo.createEmailVerificationToken({
      userId: user!.id,
      tokenHash,
      expiresAt,
    });
    await this.redis.set(`email-verify:${rawToken}`, user!.id, 86400);
    const regEmail = user!.email ?? '';
    if (regEmail) {
      await this.email.sendVerificationEmail(regEmail, rawToken);
    }

    this.marketingEvents.emit({
      eventType: 'customer.registered',
      userId: user!.id,
      payload: {
        email: user!.email,
        firstName: user!.firstName,
        lastName: user!.lastName,
        source: meta.platform ?? 'web',
      },
    });

    const session = await this.issueSession(
      { id: user!.id, email: user!.email, roleId: role.id },
      meta,
      true, // 180-day refresh token — matches OTP / magic-link behaviour
    );

    return {
      user: {
        id: user!.id,
        email: user!.email,
        firstName: user!.firstName,
        lastName: user!.lastName,
        role: session.roleName,
      },
      tokens: session.tokens,
      refreshTtlMs: session.refreshTtlMs,
      transport: session.transport,
    };
  }

  async login(input: LoginInput, meta: SessionMeta) {
    let user;
    if (input.phone) {
      const phoneData = validatePhone(input.phone);
      if (!phoneData.valid) {
        await this.repo.logLogin({
          email: input.phone,
          success: false,
          failureReason: 'invalid_credentials',
          ipAddress: meta.ip,
          userAgent: meta.userAgent,
        });
        throw new UnauthorizedException({ code: 'PHONE_INVALID', message: phoneData.error });
      }
      user = (await this.usersRepo.findLiveUsersByPhone(phoneData.normalized))[0];
    } else if (input.email) {
      user = (await this.repo.findUserByEmail(input.email.toLowerCase().trim()))[0];
    }

    if (!user?.passwordHash) {
      await this.repo.logLogin({
        email: input.email?.toLowerCase() ?? input.phone ?? '',
        success: false,
        failureReason: 'invalid_credentials',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      void this.securityAudit?.record({
        eventType: 'login_failure',
        severity: 'low',
        actorType: 'customer',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        payload: { email: input.email?.toLowerCase() ?? input.phone, reason: 'invalid_credentials' },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (this.isLocked(user.lockedUntil)) {
      throw new ForbiddenException('Account temporarily locked. Try again later.');
    }

    const valid = compareSync(input.password, user.passwordHash);
    if (!valid) {
      const attempts = (user.failedLoginAttempts ?? 0) + 1;
      const updates: Partial<typeof user> = { failedLoginAttempts: attempts };
      if (attempts >= MAX_LOGIN_ATTEMPTS) {
        updates.lockedUntil = new Date(Date.now() + LOCKOUT_DURATION_MS);
      }
      await this.repo.updateUser(user.id, updates);
      await this.repo.logLogin({
        userId: user.id,
        email: user.email ?? '',
        success: false,
        failureReason: 'invalid_credentials',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      void this.securityAudit?.record({
        eventType: 'login_failure',
        severity: attempts >= MAX_LOGIN_ATTEMPTS ? 'high' : 'medium',
        actorType: 'customer',
        actorId: user.id,
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
        payload: { attempts, locked: attempts >= MAX_LOGIN_ATTEMPTS },
      });
      void this.fraud?.evaluate({
        signalType: 'velocity_login',
        userId: user.id,
        ipAddress: meta.ip,
        context: { attempts },
      });
      void this.bot?.shouldChallenge('login', { failureCount: attempts, ipAddress: meta.ip });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status !== 'active') throw new UnauthorizedException('Account is not active');

    await this.repo.updateUser(user.id, { failedLoginAttempts: 0, lockedUntil: null });

    const recent = await this.repo.getRecentLogins(user.id, 5);
    const knownIps = new Set(recent.map((r) => r.ipAddress).filter(Boolean));
    if (meta.ip && knownIps.size > 0 && !knownIps.has(meta.ip)) {
      // Phone-only OTP users may not have an email yet
      if (user.email) {
        await this.queue.addJob(QUEUE_NAMES.EMAIL, 'suspicious-login', {
          to: user.email,
          subject: 'New sign-in detected',
          ip: meta.ip,
        });
      }
      void this.fraud?.evaluate({
        signalType: 'suspicious_login',
        userId: user.id,
        ipAddress: meta.ip,
        context: { newDevice: true },
      });
    }

    // A native app never keeps a 7-day session: there is no shared-computer
    // risk to trade against, and a silent weekly logout reads as a bug.
    const rememberMe = input.rememberMe || meta.transport === 'bearer';
    const session = await this.issueSession(user, meta, rememberMe);
    await this.repo.logLogin({
      userId: user.id,
      email: user.email ?? '',
      success: true,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });
    void this.securityAudit?.record({
      eventType: 'login_success',
      severity: 'info',
      actorType: 'customer',
      actorId: user.id,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      payload: { transport: session.transport, platform: meta.platform ?? 'web' },
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: session.roleName,
      },
      tokens: session.tokens,
      refreshTtlMs: session.refreshTtlMs,
      transport: session.transport,
    };
  }

  /**
   * Treat a presented-but-already-consumed refresh token as a harmless
   * concurrent replay if it was consumed by a *rotation* (not a logout,
   * password change or reuse defence) within the grace window.
   */
  private isConcurrentReplay(rotatedAt: Date | null | undefined): boolean {
    if (!rotatedAt) return false;
    return Date.now() - rotatedAt.getTime() <= REFRESH_ROTATION_GRACE_MS;
  }

  private async denyAsReuse(userId: string): Promise<never> {
    await this.repo.revokeAllUserTokens(userId);
    await this.repo.revokeAllSessions(userId);
    throw new UnauthorizedException('Refresh token reuse detected');
  }

  /**
   * Rotate a refresh token.
   *
   * The previous implementation treated ANY already-revoked token as theft and
   * responded by revoking every refresh token and every session for the user.
   * That fired constantly in normal use: the frontend proxy refreshes on any
   * 401, and once the 15-minute access token expires a single page load 401s on
   * several concurrent API calls at once, all carrying the same refresh cookie.
   * One request won the rotation, its siblings arrived a few milliseconds later
   * holding the now-revoked token, and the reuse handler destroyed the brand-new
   * session the winner had just created — logging the customer out of every
   * device. That is the "random / roughly hourly / logged out on refresh"
   * report.
   *
   * Now: rotation is a compare-and-set, losers of that race fall into a bounded
   * replay window, and only a token consumed outside that window (or revoked by
   * something other than rotation) is treated as genuine reuse.
   */
  async refresh(refreshToken: string, presentedVia: 'body' | 'cookie' = 'body') {
    const tokenHash = hashToken(refreshToken);
    const [stored] = await this.repo.findRefreshTokenByHash(tokenHash);
    if (!stored) throw new UnauthorizedException('Invalid refresh token');

    // The session's transport — not anything the request claims — decides
    // which channel this token may arrive on. A bearer session's token is
    // only ever handed out in a JSON body, so one arriving as a cookie was
    // planted in a browser by someone who obtained it elsewhere. Treat it as
    // theft: refuse, and revoke everything the user has, exactly as token
    // reuse is handled. Checked before rotation so the planted token is
    // never consumed as a legitimate refresh.
    const [boundSession] = await this.repo.findSessionByRefreshTokenId(stored.id);
    if (boundSession?.transport === 'bearer' && presentedVia === 'cookie') {
      this.logger.warn(`Bearer-session refresh token presented via cookie for user ${stored.userId}`);
      void this.securityAudit?.record({
        eventType: 'refresh_transport_mismatch',
        severity: 'high',
        actorType: 'customer',
        actorId: stored.userId,
        payload: { sessionId: boundSession.id },
      });
      await this.denyAsReuse(stored.userId);
    }

    // Expiry is checked before the revocation branch: an expired token is just
    // an expired session, never a security incident, and must not nuke a user's
    // other devices.
    if (stored.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    if (stored.revokedAt) {
      if (!this.isConcurrentReplay(stored.rotatedAt)) {
        await this.denyAsReuse(stored.userId);
      }
      this.logger.debug(`Concurrent refresh replay accepted for user ${stored.userId}`);
    } else {
      const won = await this.repo.consumeRefreshTokenForRotation(stored.id);
      if (!won) {
        // Another request rotated this exact row between our SELECT and UPDATE.
        // Re-read to see whether that was a rotation (fine) or a revocation.
        const [current] = await this.repo.findRefreshTokenByHash(tokenHash);
        if (!this.isConcurrentReplay(current?.rotatedAt)) {
          await this.denyAsReuse(stored.userId);
        }
      }
    }

    const [user] = await this.repo.findUserById(stored.userId);
    if (!user) throw new UnauthorizedException('User not found');

    // Carry the original session's "remember me" duration across rotation.
    // The refresh_tokens row has no rememberMe column, so it's inferred from
    // the token's actual granted lifetime (createdAt → expiresAt) rather than
    // defaulting rememberMe to false here: that default previously reset
    // every 30-day remembered session down to the base 7-day TTL on its very
    // first silent refresh (which happens within minutes of sign-in, since
    // access tokens live only 15 minutes) — a signed-in customer's session
    // would then quietly die a week later instead of the 30 days they were
    // promised, surfacing as an unexplained, seemingly random logout.
    const priorTtlMs = stored.expiresAt.getTime() - stored.createdAt.getTime();
    const rememberMe = priorTtlMs > REFRESH_TTL_MS;

    // Carry the device's existing session forward rather than creating a new
    // one on every rotation (see issueSession's `existingSessionId`).
    const existingSession = boundSession;
    const session = await this.issueSession(
      user,
      { transport: (existingSession?.transport as AuthTransport | undefined) ?? 'cookie' },
      rememberMe,
      existingSession?.id,
    );

    return {
      ...session.tokens,
      refreshTtlMs: session.refreshTtlMs,
      transport: session.transport,
    };
  }

  /**
   * `refreshToken` present → log out THIS device only.
   * `refreshToken` absent  → log out every device (the /auth/logout-all path).
   *
   * The single-device branch used to call revokeAllSessions(userId) behind an
   * `if (stored.id)` that is always true, so "log out" on one browser silently
   * signed the customer out everywhere — including the phone in their pocket.
   */
  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      const [stored] = await this.repo.findRefreshTokenByHash(tokenHash);
      if (stored) {
        // Belongs to someone else — never let one user's cookie revoke another's
        // session just because the access token said they were signed in.
        if (stored.userId !== userId) {
          throw new UnauthorizedException('Refresh token does not belong to this user');
        }
        await this.repo.revokeRefreshToken(stored.id);
        await this.repo.revokeSessionByRefreshTokenId(userId, stored.id);
      }
    } else {
      await this.repo.revokeAllUserTokens(userId);
      await this.repo.revokeAllSessions(userId);
      // Every device is signed out, so none of them should keep receiving
      // this account's pushes.
      await this.deviceTokens?.revokeAllForUser(userId, 'logout_all');
    }
    return { message: 'Logged out successfully' };
  }

  async changePassword(userId: string, input: ChangePasswordInput, revokeOthers = true) {
    const [user] = await this.repo.findUserById(userId);
    if (!user?.passwordHash) throw new UnauthorizedException('User not found');
    if (!compareSync(input.currentPassword, user.passwordHash)) {
      throw new BadRequestException('Current password is incorrect');
    }
    const passwordHash = hashSync(input.newPassword, 12);
    await this.repo.updateUser(userId, { passwordHash, passwordChangedAt: new Date() });
    await this.orderNotifications.sendPasswordChanged(userId);
    if (revokeOthers) {
      await this.repo.revokeAllUserTokens(userId);
      await this.repo.revokeAllSessions(userId);
      await this.deviceTokens?.revokeAllForUser(userId, 'password_changed');
    }
    return { message: 'Password changed successfully' };
  }

  async sendOtp(input: OtpSendInput) {
    const requestId = `otp_${randomUUID().slice(0, 8)}`;
    try {
      const code = this.email.generateOtpCode();
      const codeHash = hashToken(code);

      let normalizedIdentifier = input.identifier;
      let phoneData: PhoneValidationResult | null = null;

      if (input.type === 'phone') {
        phoneData = validatePhone(input.identifier);
        if (!phoneData.valid) {
          this.logger.warn(`[${requestId}] OTP send rejected: invalid phone ${maskPhone(input.identifier)}`);
          throw new BadRequestException({ code: 'PHONE_INVALID', message: phoneData.error });
        }
        normalizedIdentifier = phoneData.normalized;
      }

      const logIdentifier = input.type === 'phone'
        ? maskPhone(normalizedIdentifier)
        : normalizedIdentifier.replace(/@.*/, '***');

      // Enforce resend cooldown per phone/email
      const cooldownKey = `otp:cooldown:${normalizedIdentifier}`;
      const cooldown = await this.redis.get(cooldownKey);
      if (cooldown) {
        const remaining = Math.max(1, parseInt(cooldown, 10));
        this.logger.warn(`[${requestId}] OTP send rate-limited: ${logIdentifier}`);
        throw new BadRequestException({
          code: 'OTP_RATE_LIMITED',
          message: `Please wait ${remaining}s before requesting a new code.`,
        });
      }

      // Revoke any stale active OTPs for this identifier so the partial unique
      // index on (identifier, type, consumed_at IS NULL, expires_at > now()) does
      // not reject the insert.  Without this, a second OTP request before the
      // first one expires causes a 500 "unexpected error" — exactly the symptom
      // reported in production.
      await this.repo.revokePendingOtps(normalizedIdentifier, input.type);

      // Try the insert once.  In the unlikely event of a true race (two requests
      // at the exact same millisecond for the same identifier), catch the
      // constraint violation, revoke any winner, and retry once.
      try {
        await this.repo.createOtp({
          identifier: normalizedIdentifier,
          type: input.type,
          codeHash,
          expiresAt: this.email.getOtpExpiry(),
          attempts: 0,
        });
      } catch (insertErr: unknown) {
        const pgCode = (insertErr as { code?: string } | null)?.code;
        if (pgCode !== '23505') throw insertErr; // Not a unique violation — rethrow
        // True unique-violation race: revoke and retry exactly once.
        await this.repo.revokePendingOtps(normalizedIdentifier, input.type);
        await this.repo.createOtp({
          identifier: normalizedIdentifier,
          type: input.type,
          codeHash,
          expiresAt: this.email.getOtpExpiry(),
          attempts: 0,
        });
      }

      try {
        if (input.type === 'phone') {
          const phone = phoneData!.normalized;
          const smsPromise = this.sms.sendOtp(phone, code);
          // Don't block the OTP response on SMS delivery — the code is
          // already stored in the DB and the client can verify it while the
          // SMS is still in transit.
          void smsPromise.then(
            (result) => {
              if (result.success) {
                this.logger.log(`[${requestId}] OTP SMS sent to ${logIdentifier} via ${result.messageId ?? 'nimbus'}`);
              } else {
                this.logger.warn(`[${requestId}] SMS delivery failed for ${logIdentifier}: ${result.error}`);
              }
            },
            (err) => this.logger.error(`[${requestId}] SMS send error for ${logIdentifier}: ${err instanceof Error ? err.message : err}`),
          );
        } else {
          await this.email.sendOtpEmail(normalizedIdentifier, code);
          this.logger.log(`[${requestId}] OTP email sent to ${logIdentifier}`);
        }
      } catch (err) {
        if (err instanceof BadRequestException) throw err;
        if (err instanceof ServiceUnavailableException) throw err;
        this.logger.error(`[${requestId}] Failed to send OTP: ${err instanceof Error ? err.message : err}`);
        // SMS/email send failure should not prevent OTP verification —
        // the code is already stored. Return success so the client can
        // proceed with the OTP they have.
      }

      await this.redis.set(`otp:cooldown:${normalizedIdentifier}`, '30', 30);
      return { message: 'OTP sent successfully', requestId };
    } catch (err) {
      // Log the real error so it appears in Railway logs — the global filter
      // only returns "An unexpected error occurred" to the client.
      this.logger.error(`[${requestId}] sendOtp failed`, err instanceof Error ? err.stack : err);
      // Re-throw so the global filter still formats the client response.
      throw err;
    }
  }

  async resendOtp(input: OtpSendInput) {
    if (input.type === 'phone') {
      const phoneResult = validatePhone(input.identifier);
      if (!phoneResult.valid) throw new BadRequestException({ code: 'PHONE_INVALID', message: phoneResult.error });
      const phone = phoneResult.normalized;
      const cooldownKey = `otp:cooldown:${phone}`;
      const cooldown = await this.redis.get(cooldownKey);
      if (cooldown) {
        const remaining = Math.max(1, parseInt(cooldown, 10));
        throw new BadRequestException({ code: 'OTP_RATE_LIMITED', message: `Please wait ${remaining}s before requesting a new code.` });
      }
      // Invalidate previous unverified OTPs for this phone so old codes can't be reused
      await this.repo.revokePendingOtps(phone, 'phone');
      // Generate and send fresh OTP
      return this.sendOtp({ identifier: phone, type: 'phone' });
    }

    // Email resend
    const identifier = input.identifier.toLowerCase().trim();
    await this.repo.revokePendingOtps(identifier, 'email');
    return this.sendOtp({ identifier, type: 'email' });
  }

  async verifyOtp(input: OtpVerifyInput) {
    let normalizedIdentifier = input.identifier;
    if (input.type === 'phone') {
      const phoneResult = validatePhone(input.identifier);
      if (!phoneResult.valid) throw new BadRequestException(phoneResult.error);
      normalizedIdentifier = phoneResult.normalized;
    } else {
      normalizedIdentifier = input.identifier.toLowerCase().trim();
    }

    const [otp] = await this.repo.findValidOtp(normalizedIdentifier, input.type);
    if (!otp) throw new BadRequestException({ code: 'OTP_EXPIRED', message: 'OTP expired or not found. Please request a new code.' });

    const attempts = (otp.attempts ?? 0) + 1;
    if (attempts > MAX_OTP_ATTEMPTS) {
      throw new BadRequestException({ code: 'OTP_ATTEMPTS_EXCEEDED', message: 'Too many incorrect attempts. Please request a new code.' });
    }

    const valid = hashToken(input.code) === otp.codeHash;
    if (!valid) {
      await this.repo.incrementOtpAttempts(otp.id, attempts);
      const remaining = MAX_OTP_ATTEMPTS - attempts;
      throw new BadRequestException({
        code: 'OTP_INVALID',
        message: remaining > 0
          ? `Invalid verification code. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining.`
          : 'Too many incorrect attempts. Please request a new code.',
      });
    }

    await this.repo.markOtpVerified(otp.id);

    if (input.type === 'email') {
      const [user] = await this.repo.findUserByEmail(input.identifier);
      if (user && !user.emailVerifiedAt) {
        await this.repo.updateUser(user.id, { emailVerifiedAt: new Date() });
      }
    }

    return { message: 'OTP verified successfully', verified: true };
  }

  async verifyLoginOtp(input: OtpVerifyInput, meta: SessionMeta) {
    let normalizedIdentifier: string;
    if (input.type === 'phone') {
      const phoneResult = validatePhone(input.identifier);
      if (!phoneResult.valid) throw new BadRequestException(phoneResult.error);
      normalizedIdentifier = phoneResult.normalized;
    } else {
      normalizedIdentifier = input.identifier;
    }
    const [otp] = await this.repo.findValidOtp(normalizedIdentifier, input.type);
    if (!otp) throw new BadRequestException({ code: 'OTP_EXPIRED', message: 'OTP expired or not found. Please request a new code.' });

    const attempts = (otp.attempts ?? 0) + 1;
    if (attempts > MAX_OTP_ATTEMPTS) {
      throw new BadRequestException({ code: 'OTP_ATTEMPTS_EXCEEDED', message: 'Too many incorrect attempts. Please request a new code.' });
    }

    const valid = hashToken(input.code) === otp.codeHash;
    if (!valid) {
      await this.repo.incrementOtpAttempts(otp.id, attempts);
      const remaining = MAX_OTP_ATTEMPTS - attempts;
      if (remaining <= 0) {
        throw new BadRequestException({ code: 'OTP_ATTEMPTS_EXCEEDED', message: 'Too many incorrect attempts. Please request a new code.' });
      }
      throw new BadRequestException({
        code: 'OTP_INVALID',
        message: `Invalid verification code. ${remaining} attempt${remaining !== 1 ? 's' : ''} remaining.`,
      });
    }

    await this.repo.consumeOtp(otp.id);

    let user: { id: string; email: string | null; roleId: string; firstName: string | null; lastName: string | null; status: string; lockedUntil: Date | null; failedLoginAttempts: number; phoneVerifiedAt: Date | null; emailVerifiedAt: Date | null } | undefined;

    if (input.type === 'phone') {
      const phoneResult = validatePhone(input.identifier);
      if (!phoneResult.valid) throw new BadRequestException(phoneResult.error);
      const phone = phoneResult.normalized;

      // Matches legacy spellings too, so a customer stored as `9876543210`
      // signs back in to their account instead of getting a second one.
      const matches = await this.usersRepo.findLiveUsersByPhone(phone);
      if (matches.length > 1) {
        this.logger.warn(`OTP login: ${matches.length} accounts hold ${maskPhone(phone)} in legacy spellings; using the oldest`);
      }
      const [existingByPhone] = matches;
      if (existingByPhone) {
        user = existingByPhone;
        if (!user.phoneVerifiedAt) {
          await this.repo.updateUser(user.id, { phoneVerifiedAt: new Date() });
        }
        if (user.status !== 'active') throw new UnauthorizedException({ code: 'ACCOUNT_NOT_ACTIVE', message: 'Account is not active' });
        if (this.isLocked(user.lockedUntil)) throw new ForbiddenException({ code: 'ACCOUNT_LOCKED', message: 'Account temporarily locked. Please try again later.' });
        await this.repo.updateUser(user.id, { failedLoginAttempts: 0, lockedUntil: null });
      } else {
        const [role] = await this.repo.findRoleByName(DEFAULT_CUSTOMER_ROLE);
        if (!role) throw new BadRequestException({ code: 'SERVER_ERROR', message: 'Default role not configured' });

        const [newUser] = await this.repo.createUser({
          phone: phone,
          phoneVerifiedAt: new Date(),
          roleId: role.id,
          status: 'active',
        });
        user = newUser;
        await Promise.all([
          this.loyalty.ensureAccount(user!.id),
          this.usersRepo.createPreferences({ userId: user!.id }),
        ]);
        this.marketingEvents.emit({
          eventType: 'customer.registered',
          userId: user!.id,
          payload: { source: 'otp_login', platform: meta.platform ?? 'web' },
        });
      }
    } else {
      const identifier = input.identifier.toLowerCase().trim();
      const [existingByEmail] = await this.repo.findUserByEmail(identifier);
      if (existingByEmail) {
        user = existingByEmail;
        if (!user.emailVerifiedAt) {
          await this.repo.updateUser(user.id, { emailVerifiedAt: new Date() });
        }
        if (user.status !== 'active') throw new UnauthorizedException({ code: 'ACCOUNT_NOT_ACTIVE', message: 'Account is not active' });
        if (this.isLocked(user.lockedUntil)) throw new ForbiddenException({ code: 'ACCOUNT_LOCKED', message: 'Account temporarily locked. Please try again later.' });
        await this.repo.updateUser(user.id, { failedLoginAttempts: 0, lockedUntil: null });
      } else {
        const [role] = await this.repo.findRoleByName(DEFAULT_CUSTOMER_ROLE);
        if (!role) throw new BadRequestException({ code: 'SERVER_ERROR', message: 'Default role not configured' });

        const [newUser] = await this.repo.createUser({
          email: identifier,
          emailVerifiedAt: new Date(),
          roleId: role.id,
          status: 'active',
        });
        user = newUser;
        await Promise.all([
          this.loyalty.ensureAccount(user!.id),
          this.usersRepo.createPreferences({ userId: user!.id }),
        ]);
        this.marketingEvents.emit({
          eventType: 'customer.registered',
          userId: user!.id,
          payload: { email: user!.email, source: 'otp_login', platform: meta.platform ?? 'web' },
        });
      }
    }

    const session = await this.issueSession(
      { id: user!.id, email: user!.email ?? '', roleId: user!.roleId },
      meta,
      true, // Default to remembering session for OTP login
    );

    await this.repo.logLogin({
      userId: user!.id,
      email: user!.email ?? '',
      success: true,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });
    void this.securityAudit?.record({
      eventType: 'login_success',
      severity: 'info',
      actorType: 'customer',
      actorId: user!.id,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      payload: { transport: session.transport, source: input.type === 'phone' ? 'otp_phone' : 'otp_email' },
    });

    return {
      user: {
        id: user!.id,
        email: user!.email,
        firstName: user!.firstName,
        lastName: user!.lastName,
        role: session.roleName,
      },
      tokens: session.tokens,
      refreshTtlMs: session.refreshTtlMs,
      transport: session.transport,
    };
  }

  async forgotPassword(input: ForgotPasswordInput) {
    let user;
    if (input.phone) {
      const phone = toIndianE164(input.phone);
      if (phone) user = (await this.usersRepo.findLiveUsersByPhone(phone))[0];
    } else if (input.email) {
      user = (await this.repo.findUserByEmail(input.email))[0];
    }
    if (!user) return { message: 'If the account exists, a reset link has been sent' };

    const rawToken = randomUUID();
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + 3600000);
    await this.repo.createPasswordResetToken({ userId: user.id, tokenHash, expiresAt });
    await this.redis.set(`password-reset:${rawToken}`, user.id, 3600);

    if (user.email) {
      await this.email.sendPasswordResetEmail(user.email, rawToken);
    }
    return { message: 'If the account exists, a reset link has been sent' };
  }

  async resetPassword(input: ResetPasswordInput) {
    const tokenHash = hashToken(input.token);
    let userId = await this.redis.get(`password-reset:${input.token}`);
    const [dbToken] = await this.repo.findPasswordResetToken(tokenHash);
    if (!userId && dbToken) userId = dbToken.userId;
    if (!userId) throw new BadRequestException('Invalid or expired reset token');

    const passwordHash = hashSync(input.password, 12);
    await this.repo.updateUser(userId, { passwordHash, passwordChangedAt: new Date() });
    await this.repo.revokeAllUserTokens(userId);
    await this.repo.revokeAllSessions(userId);
    await this.deviceTokens?.revokeAllForUser(userId, 'password_reset');
    if (dbToken) await this.repo.markPasswordResetUsed(dbToken.id);
    await this.redis.del(`password-reset:${input.token}`);
    return { message: 'Password reset successfully' };
  }

  async verifyEmail(token: string) {
    const tokenHash = hashToken(token);
    let userId = await this.redis.get(`email-verify:${token}`);
    const [dbToken] = await this.repo.findEmailVerificationToken(tokenHash);
    if (!userId && dbToken) userId = dbToken.userId;
    if (!userId) throw new BadRequestException('Invalid or expired verification token');

    await this.repo.updateUser(userId, { emailVerifiedAt: new Date() });
    if (dbToken) await this.repo.markEmailVerificationUsed(dbToken.id);
    await this.redis.del(`email-verify:${token}`);
    return { message: 'Email verified successfully' };
  }

  async listSessions(userId: string) {
    const sessions = await this.repo.listSessions(userId);
    return sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      deviceFingerprint: s.deviceFingerprint,
      transport: (s.transport as AuthTransport) ?? 'cookie',
      clientPlatform: s.clientPlatform ?? null,
      appVersion: s.appVersion ?? null,
      lastActiveAt: s.lastActiveAt,
      expiresAt: s.expiresAt,
      createdAt: s.createdAt,
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    await this.repo.revokeSession(sessionId, userId);
    return { message: 'Session revoked' };
  }
}
