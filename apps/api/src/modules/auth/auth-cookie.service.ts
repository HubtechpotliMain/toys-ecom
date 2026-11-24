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

  /**
   * A cookie is only deleted by a Set-Cookie whose Domain and Path match the
   * one that created it. These cookies are written with COOKIE_DOMAIN, so
   * clearing them without it left the originals in the browser: sign-out
   * removed nothing. The host-only form is cleared too, for cookies written
   * before COOKIE_DOMAIN was configured.
   */
  private clear(res: Response, name: string) {
    const domain = this.config.cookieDomain;
    res.clearCookie(name, { path: '/' });
    if (domain) res.clearCookie(name, { path: '/', domain });
  }

  clearCustomerCookies(res: Response) {
    this.clear(res, REFRESH_COOKIE);
    this.clear(res, CSRF_COOKIE);
  }

  clearAdminCookies(res: Response) {
    this.clear(res, ADMIN_REFRESH_COOKIE);
    // The CSRF cookie is shared with a customer session on the same parent
    // domain and carries no authority, so admin sign-out leaves it in place
    // rather than breaking a storefront session open in the same browser.
  }

  static readonly REFRESH_COOKIE = REFRESH_COOKIE;
  static readonly ADMIN_REFRESH_COOKIE = ADMIN_REFRESH_COOKIE;
  static readonly CSRF_COOKIE = CSRF_COOKIE;
}
