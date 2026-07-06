import {
  BadRequestException,
  ConflictException,
  Injectable,
  OnModuleInit,
  UnauthorizedException,
} from '@nestjs/common';
import { hashSync, compareSync } from 'bcryptjs';
import { hashToken } from '@repo/utils';
import type {
  ForgotPasswordInput,
  LoginInput,
  OtpSendInput,
  OtpVerifyInput,
  RegisterInput,
  ResetPasswordInput,
} from './auth.dto';
import { AuthRepository } from './auth.repository';
import { EmailService, MAX_OTP_ATTEMPTS, TokenService, DEFAULT_CUSTOMER_ROLE } from './auth.helpers';
import { RedisService } from '../../redis/redis.module';
import { QueueService } from '../../queue/queue.module';
import { QUEUE_NAMES } from '../../common/constants';

@Injectable()
export class AuthService implements OnModuleInit {
  constructor(
    private readonly repo: AuthRepository,
    private readonly tokens: TokenService,
    private readonly email: EmailService,
    private readonly redis: RedisService,
    private readonly queue: QueueService,
  ) {}

  onModuleInit() {
    this.queue.registerWorker(QUEUE_NAMES.EMAIL, async (job) => {
      await this.email.processEmailJob(job.name, job.data as Record<string, string>);
    });
  }

  async register(input: RegisterInput, meta: { ip?: string; userAgent?: string }) {
    const existing = await this.repo.findUserByEmail(input.email);
    if (existing.length) throw new ConflictException('Email already registered');

    const [role] = await this.repo.findRoleByName(DEFAULT_CUSTOMER_ROLE);
    if (!role) throw new BadRequestException('Default role not configured');

    const passwordHash = hashSync(input.password, 12);
    const [user] = await this.repo.createUser({
      email: input.email.toLowerCase(),
      passwordHash,
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      roleId: role.id,
      status: 'active',
    });

    const verifyToken = hashToken(crypto.randomUUID());
    await this.redis.set(`email-verify:${verifyToken}`, user!.id, 86400);
    await this.email.sendVerificationEmail(user!.email, verifyToken);

    const issued = await this.tokens.issueUserTokens({
      id: user!.id,
      email: user!.email,
      role: role.name,
    });
    const refreshExpiry = new Date(Date.now() + 7 * 86400000);
    const [rt] = await this.repo.createRefreshToken({
      userId: user!.id,
      tokenHash: issued.refreshTokenHash,
      expiresAt: refreshExpiry,
    });
    await this.repo.createSession({
      userId: user!.id,
      refreshTokenId: rt!.id,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      expiresAt: refreshExpiry,
    });

    return {
      user: {
        id: user!.id,
        email: user!.email,
        firstName: user!.firstName,
        lastName: user!.lastName,
        role: role.name,
      },
      tokens: {
        accessToken: issued.accessToken,
        refreshToken: issued.refreshToken,
        expiresIn: issued.expiresIn,
      },
    };
  }

  async login(input: LoginInput, meta: { ip?: string; userAgent?: string }) {
    const [user] = await this.repo.findUserByEmail(input.email);
    if (!user?.passwordHash) {
      await this.repo.logLogin({
        email: input.email.toLowerCase(),
        success: false,
        failureReason: 'invalid_credentials',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    const valid = compareSync(input.password, user.passwordHash);
    if (!valid) {
      await this.repo.logLogin({
        userId: user.id,
        email: user.email,
        success: false,
        failureReason: 'invalid_credentials',
        ipAddress: meta.ip,
        userAgent: meta.userAgent,
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    if (user.status !== 'active') throw new UnauthorizedException('Account is not active');

    const [role] = await this.repo.findRoleByName(DEFAULT_CUSTOMER_ROLE);
    const userRole = user.roleId ? (await this.repo.findRoleById(user.roleId))?.[0] : role;
    const roleName = userRole?.name ?? role?.name ?? DEFAULT_CUSTOMER_ROLE;

    const issued = await this.tokens.issueUserTokens({
      id: user.id,
      email: user.email,
      role: roleName,
    });
    const refreshExpiry = new Date(Date.now() + 7 * 86400000);
    const [rt] = await this.repo.createRefreshToken({
      userId: user.id,
      tokenHash: issued.refreshTokenHash,
      expiresAt: refreshExpiry,
    });
    await this.repo.createSession({
      userId: user.id,
      refreshTokenId: rt!.id,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
      expiresAt: refreshExpiry,
    });
    await this.repo.logLogin({
      userId: user.id,
      email: user.email,
      success: true,
      ipAddress: meta.ip,
      userAgent: meta.userAgent,
    });

    return {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        role: roleName,
      },
      tokens: {
        accessToken: issued.accessToken,
        refreshToken: issued.refreshToken,
        expiresIn: issued.expiresIn,
      },
    };
  }

  async refresh(refreshToken: string) {
    const tokenHash = hashToken(refreshToken);
    const [stored] = await this.repo.findRefreshTokenByHash(tokenHash);
    if (!stored) throw new UnauthorizedException('Invalid refresh token');

    const [user] = await this.repo.findUserById(stored.userId);
    if (!user) throw new UnauthorizedException('User not found');

    await this.repo.revokeRefreshToken(stored.id);
    const [userRole] = await this.repo.findRoleById(user.roleId);
    const roleName = userRole?.name ?? DEFAULT_CUSTOMER_ROLE;
    const issued = await this.tokens.issueUserTokens({
      id: user.id,
      email: user.email,
      role: roleName,
    });
    const refreshExpiry = new Date(Date.now() + 7 * 86400000);
    await this.repo.createRefreshToken({
      userId: user.id,
      tokenHash: issued.refreshTokenHash,
      expiresAt: refreshExpiry,
    });

    return {
      accessToken: issued.accessToken,
      refreshToken: issued.refreshToken,
      expiresIn: issued.expiresIn,
    };
  }

  async logout(userId: string, refreshToken?: string) {
    if (refreshToken) {
      const tokenHash = hashToken(refreshToken);
      const [stored] = await this.repo.findRefreshTokenByHash(tokenHash);
      if (stored) await this.repo.revokeRefreshToken(stored.id);
    } else {
      await this.repo.revokeAllUserTokens(userId);
    }
    return { message: 'Logged out successfully' };
  }

  async sendOtp(input: OtpSendInput) {
    const code = this.email.generateOtpCode();
    const codeHash = hashToken(code);
    await this.repo.createOtp({
      identifier: input.identifier,
      type: input.type,
      codeHash,
      expiresAt: this.email.getOtpExpiry(),
    });
    if (input.type === 'email') {
      await this.email.sendOtpEmail(input.identifier, code);
    }
    return { message: 'OTP sent successfully' };
  }

  async verifyOtp(input: OtpVerifyInput) {
    const [otp] = await this.repo.findValidOtp(input.identifier, input.type);
    if (!otp) throw new BadRequestException('OTP expired or not found');

    const attempts = parseInt(otp.attempts, 10) + 1;
    if (attempts > MAX_OTP_ATTEMPTS) throw new BadRequestException('Too many OTP attempts');

    const valid = hashToken(input.code) === otp.codeHash;
    if (!valid) {
      await this.repo.incrementOtpAttempts(otp.id, String(attempts));
      throw new BadRequestException('Invalid OTP');
    }

    await this.repo.markOtpVerified(otp.id);

    if (input.type === 'email') {
      const [user] = await this.repo.findUserByEmail(input.identifier);
      if (user) {
        await this.repo.updateUser(user.id, { emailVerifiedAt: new Date() });
      }
    }

    return { message: 'OTP verified successfully', verified: true };
  }

  async forgotPassword(input: ForgotPasswordInput) {
    const [user] = await this.repo.findUserByEmail(input.email);
    if (!user) return { message: 'If the email exists, a reset link has been sent' };

    const token = hashToken(crypto.randomUUID());
    await this.redis.set(`password-reset:${token}`, user.id, 3600);
    await this.email.sendPasswordResetEmail(user.email, token);
    return { message: 'If the email exists, a reset link has been sent' };
  }

  async resetPassword(input: ResetPasswordInput) {
    const userId = await this.redis.get(`password-reset:${input.token}`);
    if (!userId) throw new BadRequestException('Invalid or expired reset token');

    const passwordHash = hashSync(input.password, 12);
    await this.repo.updateUser(userId, { passwordHash });
    await this.repo.revokeAllUserTokens(userId);
    await this.redis.del(`password-reset:${input.token}`);
    return { message: 'Password reset successfully' };
  }

  async verifyEmail(token: string) {
    const userId = await this.redis.get(`email-verify:${token}`);
    if (!userId) throw new BadRequestException('Invalid or expired verification token');

    await this.repo.updateUser(userId, { emailVerifiedAt: new Date() });
    await this.redis.del(`email-verify:${token}`);
    return { message: 'Email verified successfully' };
  }

  async listSessions(userId: string) {
    const sessions = await this.repo.listSessions(userId);
    return sessions.map((s) => ({
      id: s.id,
      ipAddress: s.ipAddress,
      userAgent: s.userAgent,
      lastActiveAt: s.lastActiveAt,
      expiresAt: s.expiresAt,
    }));
  }

  async revokeSession(userId: string, sessionId: string) {
    await this.repo.revokeSession(sessionId, userId);
    return { message: 'Session revoked' };
  }
}
