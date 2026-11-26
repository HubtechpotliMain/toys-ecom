import { timingSafeEqual } from 'crypto';
import { isIP } from 'net';
import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler';
import type { Request } from 'express';
import { AppConfigService } from '../../config/config.service';
import { isProbePath } from './probe-paths';

/**
 * Global rate limiter.
 *
 * Skips health/metrics probes so orchestrators don't trip the ceiling, and
 * keys *authenticated* customer traffic by user id instead of source IP:
 * Indian mobile carriers put thousands of subscribers behind one CGNAT
 * address, so an IP-keyed 300/min budget is shared by a whole tower's worth
 * of shoppers. The token is verified (signature + expiry) before it is
 * trusted as a key — an unverified header would let a caller mint a fresh
 * bucket per request. Anonymous and admin traffic keep the IP key.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  constructor(
    options: ThrottlerModuleOptions,
    storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {
    super(options, storageService, reflector);
  }

  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const request = req as unknown as Request;
    const auth = request.headers?.authorization;
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
      try {
        const payload = this.jwt.verify<{ sub?: string; type?: string }>(auth.slice(7), {
          secret: this.config.jwtAccessSecret,
        });
        if (payload?.type === 'user' && payload.sub) return `user:${payload.sub}`;
      } catch {
        // Invalid/expired/admin token — fall through to the IP key.
      }
    }
    const forwarded = this.forwardedShopperIp(request);
    if (forwarded) return forwarded;
    return request.ip ?? request.socket?.remoteAddress ?? 'anonymous';
  }

  /**
   * The storefront's /api/proxy relays browser calls (cart, wishlist, view
   * counts, pincode checks) from the Cloudflare Worker, so `req.ip` is the
   * Worker's egress address and every shopper shared its one 300/min bucket —
   * the same bucket product-page renders drew on. The proxy names the shopper's
   * own address (Cloudflare's CF-Connecting-IP) in X-Storefront-Client-IP.
   * That header is only believed alongside the shared render key: from anyone
   * else it would let a caller choose a fresh bucket per request.
   */
  private forwardedShopperIp(req: Request): string | null {
    if (!this.hasRenderKey(req)) return null;
    const given = req.headers?.['x-storefront-client-ip'];
    if (typeof given !== 'string') return null;
    const ip = given.trim();
    return isIP(ip) ? ip : null;
  }

  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const path = req.path || req.url?.split('?')[0] || '';
    if (isProbePath(path)) return true;
    if (this.isStorefrontRender(req)) return true;
    return super.shouldSkip(context);
  }

  /**
   * The storefront's server-side renders reach this API from a few shared
   * Vercel egress IPs, so as anonymous traffic they all drew on a handful of
   * 300/min buckets. A crawler walking the catalogue exhausted them, product
   * reads came back 429, and the storefront rendered (and cached) "Product Not
   * Found" for live products. Catalogue reads that carry the shared secret are
   * exempt. Writes never are, and neither is anything under /admin: the
   * storefront's login server action also runs on the server, and OTP sends
   * must keep their limits. Without STOREFRONT_RENDER_KEY nothing is exempt.
   * A relayed shopper call (it names a client IP) is never exempt: it is
   * limited per shopper instead, by getTracker.
   */
  private isStorefrontRender(req: Request): boolean {
    if (req.method !== 'GET' && req.method !== 'HEAD') return false;
    if ((req.path || req.url || '').includes('/admin')) return false;
    if (req.headers?.['x-storefront-client-ip'] !== undefined) return false;
    return this.hasRenderKey(req);
  }

  private hasRenderKey(req: Request): boolean {
    const expected = this.config.storefrontRenderKey;
    const given = req.headers?.['x-storefront-render-key'];
    if (!expected || typeof given !== 'string') return false;
    const a = Buffer.from(given);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  }
}
