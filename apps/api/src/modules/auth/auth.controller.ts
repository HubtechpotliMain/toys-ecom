import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators';
import { ClientIp, CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import {
  ChangePasswordDto,
  ForgotPasswordDto,
  LoginDto,
  NativeOAuthDto,
  OtpSendDto,
  OtpVerifyDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto';
import { AuthService } from './auth.service';
import { AuthCookieService } from './auth-cookie.service';
import { sessionMetaFromRequest, type SessionMeta } from './auth-transport';
import { OauthEngineService, OAUTH_PROVIDERS, type OAuthProvider } from '../security/engines/oauth-engine.service';
import { MagicLinkEngineService } from '../security/engines/magic-link-engine.service';
import { NativeIdTokenService, NATIVE_OAUTH_PROVIDERS } from '../security/engines/native-id-token.service';
import { IsEmail, IsObject, IsOptional, IsString } from 'class-validator';
import { generateSecureToken } from '@repo/utils';

class MagicLinkRequestDto {
  @IsEmail()
  email!: string;
}

class MagicLinkVerifyDto {
  @IsEmail()
  email!: string;
  @IsString()
  token!: string;
}

class OAuthCompleteDto {
  @IsOptional() @IsString() code?: string;
  @IsOptional() @IsObject() profile?: {
    providerUserId: string;
    email: string;
    displayName?: string;
    avatarUrl?: string;
    accessToken?: string;
    raw?: Record<string, unknown>;
  };
}

/**
 * Customer authentication.
 *
 * Transport model (docs/mobile/01-mobile-architecture.md §6): every
 * token-issuing route reads `X-Auth-Transport`. Absent or anything but
 * `bearer` means `cookie` — the browser contract, unchanged: tokens in the
 * body AND an HttpOnly refresh cookie + readable CSRF cookie. `bearer` is the
 * native-app contract: tokens in the body only, no cookie ever set. Declaring
 * `bearer` can only take a delivery channel away, so it is never verified and
 * never consulted by any guard; `CsrfGuard` keeps deciding purely from the
 * cookies actually present on a request.
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: AuthCookieService,
    private readonly oauth: OauthEngineService,
    private readonly magicLink: MagicLinkEngineService,
    private readonly nativeIdToken: NativeIdTokenService,
  ) {}

  /** Cookie delivery only for cookie-transport sessions. */
  private deliver(
    res: Response,
    result: { transport: 'cookie' | 'bearer'; refreshTtlMs: number; tokens: { refreshToken: string } },
  ) {
    if (result.transport === 'cookie') {
      this.cookies.setCustomerRefreshCookie(res, result.tokens.refreshToken, result.refreshTtlMs);
    }
  }

  private meta(req: Request, ip?: string): SessionMeta {
    return sessionMetaFromRequest(req, ip);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.register(dto, this.meta(req, ip));
    this.deliver(res, result);
    return result;
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('login')
  async login(
    @Body() dto: LoginDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto, this.meta(req, ip));
    this.deliver(res, result);
    return result;
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Which channel the token actually arrived on — the service compares it
    // with the channel the session was issued for (§6.3 rule 3).
    const fromBody = dto.refreshToken;
    const fromCookie = req.cookies?.[AuthCookieService.REFRESH_COOKIE] as string | undefined;
    const token = fromBody || fromCookie;
    if (!token) throw new UnauthorizedException('Refresh token required');
    const result = await this.auth.refresh(token, fromBody ? 'body' : 'cookie');
    if (result.transport === 'cookie') {
      this.cookies.setCustomerRefreshCookie(res, result.refreshToken, result.refreshTtlMs);
    }
    return result;
  }

  @ApiBearerAuth()
  @Post('logout')
  async logout(
    @CurrentUser() user: JwtPayload,
    @Body() body: { refreshToken?: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token =
      body.refreshToken || (req.cookies?.[AuthCookieService.REFRESH_COOKIE] as string | undefined);

    // Explicitly require a token to log out a single session.
    // If we want to log out all sessions, we should use the logout-all endpoint.
    if (token) {
      const result = await this.auth.logout(user.sub, token);
      this.cookies.clearCustomerCookies(res);
      return result;
    }

    // Fallback if no token was provided but they want to log out
    this.cookies.clearCustomerCookies(res);
    return { message: 'Logged out successfully (client only)' };
  }

  @ApiBearerAuth()
  @Post('logout-all')
  async logoutAll(
    @CurrentUser() user: JwtPayload,
    @Res({ passthrough: true }) res: Response,
  ) {
    // Calling logout without a refresh token revokes all sessions
    const result = await this.auth.logout(user.sub);
    this.cookies.clearCustomerCookies(res);
    return result;
  }

  @ApiBearerAuth()
  @Post('change-password')
  changePassword(@CurrentUser() user: JwtPayload, @Body() dto: ChangePasswordDto) {
    return this.auth.changePassword(user.sub, dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('otp/send')
  sendOtp(@Body() dto: OtpSendDto) {
    return this.auth.sendOtp(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('otp/verify')
  verifyOtp(@Body() dto: OtpVerifyDto) {
    return this.auth.verifyOtp(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('otp/verify-login')
  async verifyLoginOtp(
    @Body() dto: OtpVerifyDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.verifyLoginOtp(dto, this.meta(req, ip));
    this.deliver(res, result);
    return result;
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('otp/resend')
  resendOtp(
    @Body() dto: OtpSendDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.auth.resendOtp(dto);
  }

  // TEMPORARY DEBUG — remove after fixing OTP
  @Public()
  @Get('debug/sms-config')
  debugSmsConfig(@Req() req: Request) {
    const result = (req.app.get('smsProvider') as any)?.getDebugConfig?.();
    return { success: true, data: result };
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 3 } })
  @Get('debug/sms-test')
  debugSmsTest(@Query('phone') phone: string) {
    return (req.app.get('smsProvider') as any)?.testSend(phone);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('forgot-password')
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto);
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('reset-password')
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Public()
  @Get('verify-email')
  verifyEmail(@Query('token') token: string) {
    return this.auth.verifyEmail(token);
  }

  @ApiBearerAuth()
  @Get('sessions')
  sessions(@CurrentUser() user: JwtPayload) {
    return this.auth.listSessions(user.sub);
  }

  @ApiBearerAuth()
  @Delete('sessions/:id')
  revokeSession(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.auth.revokeSession(user.sub, id);
  }

  // ── OAuth (Google / Apple / Facebook / GitHub) ─────────────

  @Public()
  @Get('oauth/providers')
  oauthProviders() {
    return this.oauth.listProviders();
  }

  @Public()
  @Get('oauth/:provider/start')
  oauthStart(@Param('provider') provider: string) {
    if (!(OAUTH_PROVIDERS as readonly string[]).includes(provider)) {
      throw new UnauthorizedException('Unsupported OAuth provider');
    }
    const state = generateSecureToken(16);
    const url = this.oauth.getAuthorizationUrl(provider as OAuthProvider, state);
    return { url, state, provider };
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @Post('oauth/:provider/callback')
  async oauthCallback(
    @Param('provider') provider: string,
    @Body() dto: OAuthCompleteDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!(OAUTH_PROVIDERS as readonly string[]).includes(provider)) {
      throw new UnauthorizedException('Unsupported OAuth provider');
    }
    const result = await this.oauth.completeOAuth(provider as OAuthProvider, {
      code: dto.code,
      profile: dto.profile,
      meta: this.meta(req, ip),
    });
    this.deliver(res, result);
    return result;
  }

  /**
   * Native sign-in (Google Sign-In / Sign in with Apple on a device).
   *
   * The app receives an ID token from the platform SDK and posts it here. The
   * server verifies the signature against the provider's published keys and
   * checks issuer, audience (the configured mobile client ids / bundle id)
   * and expiry before treating a single claim as truth — the token itself is
   * the proof, never a client-supplied profile.
   */
  @Public()
  @Throttle({ default: { ttl: 60000, limit: 20 } })
  @Post('oauth/:provider/native')
  async oauthNative(
    @Param('provider') provider: string,
    @Body() dto: NativeOAuthDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    if (!(NATIVE_OAUTH_PROVIDERS as readonly string[]).includes(provider)) {
      throw new UnauthorizedException('Unsupported native sign-in provider');
    }
    const verified = await this.nativeIdToken.verify(provider as 'google' | 'apple', dto.idToken, {
      fullName: dto.fullName,
    });
    const result = await this.oauth.completeNativeOAuth(provider as 'google' | 'apple', verified, this.meta(req, ip));
    this.deliver(res, result);
    return result;
  }

  // ── Magic link ────────────────────────────────────────────

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @Post('magic-link/request')
  requestMagicLink(
    @Body() dto: MagicLinkRequestDto,
    @ClientIp() ip: string,
    @Req() req: Request,
  ) {
    return this.magicLink.requestLink(dto.email, { ip, userAgent: req.headers['user-agent'] });
  }

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('magic-link/verify')
  async verifyMagicLink(
    @Body() dto: MagicLinkVerifyDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.magicLink.verifyLink(dto.email, dto.token, this.meta(req, ip));
    this.deliver(res, result);
    return result;
  }
}
