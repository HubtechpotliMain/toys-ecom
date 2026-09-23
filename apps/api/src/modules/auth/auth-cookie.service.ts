import { Injectable } from '@nestjs/common';
import type { Response } from 'express';
import { generateSecureToken } from '@repo/utils';
import { AppConfigService } from '../../config/config.service';

const REFRESH_COOKIE = 'refresh_token';
const ADMIN_REFRESH_COOKIE = 'admin_refresh_token';
const CSRF_COOKIE = 'csrf_token';

@Injectable()
export class AuthCookieService {
  constructor(private readonly config: AppConfigService) {}

  private baseCookieOptions(maxAge: number) {
    const domain = this.config.cookieDomain;
    return {
      httpOnly: true,
      secure: this.config.isProduction,
      sameSite: 'lax' as const,
      maxAge,
      path: '/',
      ...(domain ? { domain } : {}),
    };
  }

  setCustomerRefreshCookie(res: Response, token: string, maxAgeMs: number) {
    res.cookie(REFRESH_COOKIE, token, this.baseCookieOptions(maxAgeMs));
    this.setCsrfCookie(res, maxAgeMs);
  }

  setAdminRefreshCookie(res: Response, token: string, maxAgeMs: number) {
    res.cookie(ADMIN_REFRESH_COOKIE, token, this.baseCookieOptions(maxAgeMs));
    this.setCsrfCookie(res, maxAgeMs);
  }

  setCsrfCookie(res: Response, maxAgeMs?: number) {
    const csrf = generateSecureToken(32);
    const domain = this.config.cookieDomain;
    const ttl = maxAgeMs ?? 7 * 86400000;
    res.cookie(CSRF_COOKIE, csrf, {
      httpOnly: false,
      secure: this.config.isProduction,
      sameSite: 'lax',
      maxAge: ttl,
      path: '/',
      ...(domain ? { domain } : {}),
    });
    return csrf;
  }

  clearCustomerCookies(res: Response) {
    res.clearCookie(REFRESH_COOKIE, { path: '/' });
    res.clearCookie(CSRF_COOKIE, { path: '/' });
  }

  clearAdminCookies(res: Response) {
    res.clearCookie(ADMIN_REFRESH_COOKIE, { path: '/' });
    res.clearCookie(CSRF_COOKIE, { path: '/' });
  }

  static readonly REFRESH_COOKIE = REFRESH_COOKIE;
  static readonly ADMIN_REFRESH_COOKIE = ADMIN_REFRESH_COOKIE;
  static readonly CSRF_COOKIE = CSRF_COOKIE;
}
