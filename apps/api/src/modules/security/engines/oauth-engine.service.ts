import {
  Injectable,
  BadRequestException,
  UnauthorizedException,
  ServiceUnavailableException,
  Inject,
  forwardRef,
} from '@nestjs/common';
import { and, eq } from 'drizzle-orm';
import { generateSecureToken, encryptAesGcm } from '@repo/utils';
import { createDatabase, oauthIdentities, users } from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { AppConfigService } from '../../../config/config.service';
import { AuthService } from '../../auth/auth.service';
import { AuthRepository } from '../../auth/auth.repository';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';
import type { SessionMeta } from '../../auth/auth-transport';
import type { VerifiedIdentity } from './native-id-token.service';

export const OAUTH_PROVIDERS = ['google', 'apple', 'facebook', 'github'] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

@Injectable()
export class OauthEngineService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly config: AppConfigService,
    @Inject(forwardRef(() => AuthService)) private readonly auth: AuthService,
    private readonly authRepo: AuthRepository,
    private readonly audit: SecurityAuditGatewayService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  listProviders() {
    const cfg = this.config.oauth;
    return OAUTH_PROVIDERS.map((provider) => {
      const creds = cfg[provider];
      return {
        provider,
        enabled: Boolean(creds?.clientId && creds?.clientSecret),
        authorizePath: `/v1/auth/oauth/${provider}/start`,
      };
    });
  }

  getAuthorizationUrl(provider: OAuthProvider, state: string) {
    const cfg = this.config.oauth[provider];
    if (!cfg?.clientId) {
      throw new ServiceUnavailableException(`OAuth provider ${provider} is not configured`);
    }
    const redirectUri = `${this.config.oauth.redirectBaseUrl}/v1/auth/oauth/${provider}/callback`;
    const params = new URLSearchParams({
      client_id: cfg.clientId,
      redirect_uri: redirectUri,
      response_type: 'code',
      scope: provider === 'github' ? 'read:user user:email' : 'openid email profile',
      state,
    });
    if (provider === 'apple') params.set('response_mode', 'form_post');
    const base =
      provider === 'google'
        ? 'https://accounts.google.com/o/oauth2/v2/auth'
        : provider === 'facebook'
          ? 'https://www.facebook.com/v18.0/dialog/oauth'
          : provider === 'github'
            ? 'https://github.com/login/oauth/authorize'
            : 'https://appleid.apple.com/auth/authorize';
    return `${base}?${params.toString()}`;
  }

  async completeOAuth(
    provider: OAuthProvider,
    input: {
      code?: string;
      /** Verified profile — production should exchange `code` via provider APIs */
      profile?: {
        providerUserId: string;
        email: string;
        displayName?: string;
        avatarUrl?: string;
        accessToken?: string;
        raw?: Record<string, unknown>;
      };
      meta?: SessionMeta;
    },
  ) {
    let profile = input.profile;
    if (input.code) {
      // Server-side code exchange is authoritative; client-supplied profile is ignored when code is present.
      profile = await this.exchangeCodeForProfile(provider, input.code);
    } else if (profile) {
      // A client-supplied profile is unverified: anyone can post any email and be signed in as the
      // account that owns it, then have this provider linked to it. It is accepted only by the
      // automated test suite, and never when the provider has real credentials.
      const cfg = this.config.oauth[provider];
      if (this.config.nodeEnv !== 'test' || (cfg?.clientId && cfg.clientSecret)) {
        throw new BadRequestException('OAuth authorization code is required');
      }
    } else {
      throw new BadRequestException('OAuth authorization code is required');
    }
    if (!profile?.email || !profile.providerUserId) {
      throw new BadRequestException('OAuth profile incomplete');
    }

    return this.linkAndIssue(provider, profile, input.meta ?? {}, 'oauth');
  }

  /**
   * Native sign-in: the identity has already been proven by verifying the
   * provider's ID token (NativeIdTokenService), so it goes straight to the
   * same account-linking path the redirect flow uses. Only providers with a
   * verifier are accepted, and the token verifier — not this method — is what
   * rejects unverified emails.
   */
  async completeNativeOAuth(
    provider: 'google' | 'apple',
    identity: VerifiedIdentity,
    meta: SessionMeta = {},
  ) {
    return this.linkAndIssue(
      provider,
      {
        providerUserId: identity.providerUserId,
        email: identity.email,
        displayName: identity.displayName,
        avatarUrl: identity.avatarUrl,
        raw: identity.raw,
      },
      meta,
      'oauth_native',
    );
  }

  private async linkAndIssue(
    provider: OAuthProvider,
    profile: {
      providerUserId: string;
      email: string;
      displayName?: string;
      avatarUrl?: string;
      accessToken?: string;
      raw?: Record<string, unknown>;
    },
    meta: SessionMeta,
    method: 'oauth' | 'oauth_native',
  ) {
    const [existingIdentity] = await this.db
      .select()
      .from(oauthIdentities)
      .where(
        and(
          eq(oauthIdentities.provider, provider),
          eq(oauthIdentities.providerUserId, profile.providerUserId),
        ),
      )
      .limit(1);

    let userId = existingIdentity?.userId;
    if (!userId) {
      const [byEmail] = await this.authRepo.findUserByEmail(profile.email);
      if (byEmail) {
        userId = byEmail.id;
      } else {
        const created = await this.auth.register(
          {
            email: profile.email,
            password: generateSecureToken(24),
            firstName: profile.displayName?.split(' ')[0] ?? 'User',
            lastName: profile.displayName?.split(' ').slice(1).join(' ') || provider,
          },
          meta,
        );
        userId = created.user.id;
      }

      const encKey = this.config.fieldEncryptionKey;
      await this.db.insert(oauthIdentities).values({
        userId,
        provider,
        providerUserId: profile.providerUserId,
        email: profile.email,
        displayName: profile.displayName,
        avatarUrl: profile.avatarUrl,
        accessTokenEnc: profile.accessToken
          ? encryptAesGcm(profile.accessToken, encKey)
          : null,
        rawProfile: profile.raw ?? {},
      });

      if (provider === 'google') {
        await this.db
          .update(users)
          .set({ googleId: profile.providerUserId, updatedAt: new Date() })
          .where(eq(users.id, userId));
      }
    }

    const [user] = await this.authRepo.findUserById(userId);
    if (!user) throw new UnauthorizedException('User not found');

    const session = await this.auth.issueSessionForUser(user, meta, true); // 180-day refresh token
    await this.audit.record({
      eventType: 'login_success',
      severity: 'info',
      actorType: 'customer',
      actorId: userId,
      ipAddress: meta.ip,
      payload: { method, provider, transport: session.transport, platform: meta.platform ?? 'web' },
    });
    return session;
  }

  private async exchangeCodeForProfile(provider: OAuthProvider, code: string) {
    const cfg = this.config.oauth[provider];
    if (!cfg?.clientId || !cfg.clientSecret) {
      throw new ServiceUnavailableException(
        `OAuth ${provider} credentials missing. Configure env or POST a verified profile.`,
      );
    }
    const redirectUri = `${this.config.oauth.redirectBaseUrl}/v1/auth/oauth/${provider}/callback`;

    if (provider === 'google') {
      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          redirect_uri: redirectUri,
          grant_type: 'authorization_code',
        }),
      });
      if (!tokenRes.ok) throw new UnauthorizedException('Google token exchange failed');
      const tokens = (await tokenRes.json()) as { access_token: string };
      const profileRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
        headers: { Authorization: `Bearer ${tokens.access_token}` },
      });
      if (!profileRes.ok) throw new UnauthorizedException('Google profile fetch failed');
      const p = (await profileRes.json()) as {
        id: string;
        email: string;
        name?: string;
        picture?: string;
      };
      return {
        providerUserId: p.id,
        email: p.email,
        displayName: p.name,
        avatarUrl: p.picture,
        accessToken: tokens.access_token,
        raw: p as unknown as Record<string, unknown>,
      };
    }

    if (provider === 'github') {
      const tokenRes = await fetch('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          code,
          client_id: cfg.clientId,
          client_secret: cfg.clientSecret,
          redirect_uri: redirectUri,
        }),
      });
      if (!tokenRes.ok) throw new UnauthorizedException('GitHub token exchange failed');
      const tokens = (await tokenRes.json()) as { access_token: string };
      const profileRes = await fetch('https://api.github.com/user', {
        headers: {
          Authorization: `Bearer ${tokens.access_token}`,
          Accept: 'application/vnd.github+json',
        },
      });
      if (!profileRes.ok) throw new UnauthorizedException('GitHub profile fetch failed');
      const p = (await profileRes.json()) as {
        id: number;
        login: string;
        email?: string;
        name?: string;
        avatar_url?: string;
      };
      let email = p.email;
      if (!email) {
        const emailsRes = await fetch('https://api.github.com/user/emails', {
          headers: { Authorization: `Bearer ${tokens.access_token}` },
        });
        const emails = (await emailsRes.json()) as Array<{ email: string; primary: boolean }>;
        email = emails.find((e) => e.primary)?.email ?? emails[0]?.email;
      }
      if (!email) throw new BadRequestException('GitHub account has no email');
      return {
        providerUserId: String(p.id),
        email,
        displayName: p.name ?? p.login,
        avatarUrl: p.avatar_url,
        accessToken: tokens.access_token,
        raw: p as unknown as Record<string, unknown>,
      };
    }

    // Apple / Facebook — authorize URL ready; live exchange follows same pattern when secrets set
    throw new ServiceUnavailableException(
      `${provider} code exchange ready for credentials — use profile payload until live keys configured`,
    );
  }
}
