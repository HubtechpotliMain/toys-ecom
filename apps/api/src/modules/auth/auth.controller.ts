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
  OtpSendDto,
  OtpVerifyDto,
  RefreshDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.dto';
import { AuthService } from './auth.service';
import { AuthCookieService } from './auth-cookie.service';
import { OauthEngineService, OAUTH_PROVIDERS, type OAuthProvider } from '../security/engines/oauth-engine.service';
import { MagicLinkEngineService } from '../security/engines/magic-link-engine.service';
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

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly cookies: AuthCookieService,
    private readonly oauth: OauthEngineService,
    private readonly magicLink: MagicLinkEngineService,
  ) {}

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.register(dto, { ip, userAgent: req.headers['user-agent'] });
    this.cookies.setCustomerRefreshCookie(res, result.tokens.refreshToken, result.refreshTtlMs);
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
    const result = await this.auth.login(dto, { ip, userAgent: req.headers['user-agent'] });
    this.cookies.setCustomerRefreshCookie(res, result.tokens.refreshToken, result.refreshTtlMs);
    return result;
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Body() dto: RefreshDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token =
      dto.refreshToken || (req.cookies?.[AuthCookieService.REFRESH_COOKIE] as string | undefined);
    if (!token) throw new UnauthorizedException('Refresh token required');
    const result = await this.auth.refresh(token);
    this.cookies.setCustomerRefreshCookie(res, result.refreshToken, result.refreshTtlMs);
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
    const result = await this.auth.verifyLoginOtp(dto, { ip, userAgent: req.headers['user-agent'] });
    this.cookies.setCustomerRefreshCookie(res, result.tokens.refreshToken, result.refreshTtlMs);
    return result;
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
      meta: { ip, userAgent: req.headers['user-agent'] },
    });
    this.cookies.setCustomerRefreshCookie(res, result.tokens.refreshToken, result.refreshTtlMs);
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
    const result = await this.magicLink.verifyLink(dto.email, dto.token, {
      ip,
      userAgent: req.headers['user-agent'],
    });
    this.cookies.setCustomerRefreshCookie(res, result.tokens.refreshToken, result.refreshTtlMs);
    return result;
  }
}
