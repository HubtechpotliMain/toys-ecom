import { Body, Controller, Delete, Get, Param, Post, Req, Res, UnauthorizedException } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { IsEmail, IsString, MinLength } from 'class-validator';
import { AdminOnly, Public } from '../../common/decorators';
import { ClientIp, CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { AdminAuthService } from './admin-auth.service';
import { AuthCookieService } from '../auth/auth-cookie.service';

class AdminLoginDto {
  @IsEmail()
  email!: string;
  @IsString()
  password!: string;
}

class AdminChangePasswordDto {
  @IsString()
  currentPassword!: string;
  @IsString()
  @MinLength(8)
  newPassword!: string;
}

class AdminRefreshDto {
  @IsString()
  sessionToken!: string;
}

@ApiTags('admin-auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly adminAuth: AdminAuthService,
    private readonly cookies: AuthCookieService,
  ) {}

  @Public()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @Post('login')
  async login(
    @Body() dto: AdminLoginDto,
    @ClientIp() ip: string,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.adminAuth.login(dto.email, dto.password, {
      ip,
      userAgent: req.headers['user-agent'],
    });
    this.cookies.setAdminRefreshCookie(res, result.tokens.sessionToken, result.sessionTtlMs);
    return result;
  }

  @Public()
  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = req.cookies?.[AuthCookieService.ADMIN_REFRESH_COOKIE] as string | undefined;
    if (!token) throw new UnauthorizedException('Admin session token required');
    const result = await this.adminAuth.refresh(token);
    // keep admin_refresh_token cookie as-is, but ensure csrf is present/rotated
    this.cookies.setCsrfCookie(res);
    return result;
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Get('me')
  me(@CurrentUser() user: JwtPayload) {
    return this.adminAuth.me(user.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Post('change-password')
  changePassword(@CurrentUser() user: JwtPayload, @Body() dto: AdminChangePasswordDto) {
    return this.adminAuth.changePassword(user.sub, dto.currentPassword, dto.newPassword);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Post('logout')
  async logout(
    @CurrentUser() user: JwtPayload,
    @Body() body: { sessionToken?: string },
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token =
      body.sessionToken ||
      (req.cookies?.[AuthCookieService.ADMIN_REFRESH_COOKIE] as string | undefined);
    const result = await this.adminAuth.logout(user.sub, token);
    this.cookies.clearAdminCookies(res);
    return result;
  }

  // Logout that works even when access token is expired/missing.
  @Public()
  @Post('logout-cookie')
  async logoutCookie(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = req.cookies?.[AuthCookieService.ADMIN_REFRESH_COOKIE] as string | undefined;
    if (token) {
      await this.adminAuth.logoutBySessionToken(token);
    }
    this.cookies.clearAdminCookies(res);
    return { ok: true };
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Get('sessions')
  sessions(@CurrentUser() user: JwtPayload) {
    return this.adminAuth.listSessions(user.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @Delete('sessions/:id')
  revoke(@CurrentUser() user: JwtPayload, @Param('id') id: string) {
    return this.adminAuth.revokeSession(user.sub, id);
  }
}
