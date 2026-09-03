import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface JwtPayload {
  sub: string;
  email: string;
  /**
   * Role NAME at the time the token was minted.
   *
   * This is a convenience label for logging and UI only. It is NOT an
   * authorization input: `PermissionsGuard` resolves the caller's role and
   * permissions from the database on every request, because a claim baked into
   * a token cannot reflect a demotion that happened thirty seconds ago.
   */
  role: string;
  type: 'user' | 'admin';
  /**
   * Admin tokens only — `admin_users.security_version` at mint time. Any
   * privilege or credential change bumps that column, which invalidates every
   * token already in circulation on the very next request.
   */
  sv?: number;
  /** Admin tokens only — the device session this token was issued against. */
  sid?: string;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): JwtPayload | undefined => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    return request.user;
  },
);

export const GuestId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    return (request.headers['x-guest-id'] as string) || undefined;
  },
);

/** Multi-brand storefront scope — header or query */
export const BrandId = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    const header = request.headers['x-brand-id'] as string | undefined;
    if (header) return header;
    const q = request.query?.brandId;
    return typeof q === 'string' && q.length ? q : undefined;
  },
);

export const ClientIp = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): string | undefined => {
    const request = ctx.switchToHttp().getRequest<Request>();
    return (
      (request.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      request.ip ||
      request.socket.remoteAddress
    );
  },
);
