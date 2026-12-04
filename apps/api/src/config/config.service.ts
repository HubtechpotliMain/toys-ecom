import { createHash } from 'crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env.schema';
import { buildOpenAiTasks } from './openai-tasks';

@Injectable()
export class AppConfigService {
  constructor(private readonly config: ConfigService<Env, true>) {}

  get nodeEnv() {
    return this.config.get('NODE_ENV', { infer: true });
  }

  get isProduction() {
    return this.nodeEnv === 'production';
  }

  get databaseUrl() {
    return this.config.get('DATABASE_URL', { infer: true });
  }

  get redisUrl() {
    return this.config.get('REDIS_URL', { infer: true });
  }

  get meilisearchHost() {
    const host =
      this.config.get('MEILISEARCH_HOST', { infer: true }) ||
      this.config.get('MEILI_HOST', { infer: true }) ||
      '';
    return host.replace(/\/$/, '');
  }

  get meilisearchApiKey() {
    return (
      this.config.get('MEILISEARCH_API_KEY', { infer: true }) ||
      this.config.get('MEILI_MASTER_KEY', { infer: true }) ||
      ''
    );
  }

  /** Search on when host set; localhost disabled in production; SEARCH_ENABLED=false always off. */
  get searchEnabled(): boolean {
    const raw = this.config.get('SEARCH_ENABLED', { infer: true });
    if (raw === 'false' || raw === '0') return false;
    const host = this.meilisearchHost;
    if (!host) return false;
    if (/localhost|127\.0\.0\.1/i.test(host) && this.isProduction) return false;
    if (raw === 'true' || raw === '1') return true;
    return true;
  }

  get queueEnabled(): boolean {
    const raw = this.config.get('QUEUE_ENABLED', { infer: true });
    if (raw === 'false' || raw === '0') return false;
    return true;
  }

  /** Opt-out, not opt-in: an unregisterable permission locks admins out silently. */
  get rbacSyncPermissions(): boolean {
    const raw = this.config.get('RBAC_SYNC_PERMISSIONS', { infer: true });
    return raw !== 'false' && raw !== '0';
  }

  get queueMode(): 'critical' | 'all' {
    return this.config.get('QUEUE_MODE', { infer: true }) ?? 'all';
  }

  get queueRole(): 'api' | 'worker' | 'all' {
    return this.config.get('QUEUE_ROLE', { infer: true }) ?? 'all';
  }

  get queueConcurrency(): number | undefined {
    return this.config.get('QUEUE_CONCURRENCY', { infer: true });
  }

  get jwtAccessSecret() {
    return this.config.get('JWT_ACCESS_SECRET', { infer: true });
  }

  get jwtRefreshSecret() {
    return this.config.get('JWT_REFRESH_SECRET', { infer: true });
  }

  get jwtAccessExpiresIn() {
    return this.config.get('JWT_ACCESS_EXPIRES_IN', { infer: true });
  }

  get jwtRefreshExpiresIn() {
    return this.config.get('JWT_REFRESH_EXPIRES_IN', { infer: true });
  }

  /**
   * Admin access-token signing key.
   *
   * This used to fall back to `JWT_ACCESS_SECRET`. That silently collapsed the
   * boundary between the two identity systems: with the fallback active, a
   * token minted for a *customer* is signed with the same key the admin guard
   * verifies against, so the only thing standing between a storefront account
   * and the admin API was the `type: 'admin'` claim — a value inside the token
   * an attacker who ever obtained the shared secret could simply set.
   *
   * There is no fallback now. In production a missing/short key is a hard
   * startup failure (see `assertProductionSecrets`); in development a
   * deterministic key derived from the access secret keeps local setups
   * working without an extra env var, and it is never the access secret itself.
   */
  get jwtAdminSecret(): string {
    const configured = this.config.get('JWT_ADMIN_SECRET', { infer: true });
    if (configured) return configured;
    if (this.isProduction) {
      throw new Error(
        'JWT_ADMIN_SECRET is required in production and must not fall back to the customer JWT secret',
      );
    }
    return createHash('sha256')
      .update(`admin-dev-key:${this.jwtAccessSecret}`)
      .digest('hex');
  }

  /**
   * Key used to encrypt TOTP secrets at rest (AES-256-GCM). Derived from the
   * admin signing key when not set explicitly so that a fresh deployment is not
   * blocked on yet another secret, while remaining distinct from the value used
   * to sign tokens. Set `ADMIN_ENCRYPTION_KEY` to rotate independently.
   */
  get adminEncryptionKey(): string {
    const configured = this.config.get('ADMIN_ENCRYPTION_KEY', { infer: true });
    const material = configured || this.jwtAdminSecret;
    return createHash('sha256').update(`admin-field-encryption:${material}`).digest('hex');
  }

  /**
   * Fail fast at boot rather than at first admin login. A production instance
   * running without a dedicated admin secret is a security defect, and the
   * worst time to discover it is when someone is locked out.
   */
  assertProductionSecrets(): void {
    if (!this.isProduction) return;
    const adminSecret = this.config.get('JWT_ADMIN_SECRET', { infer: true });
    if (!adminSecret || adminSecret.length < 32) {
      throw new Error('JWT_ADMIN_SECRET must be set to at least 32 characters in production');
    }
    if (adminSecret === this.jwtAccessSecret) {
      throw new Error('JWT_ADMIN_SECRET must differ from JWT_ACCESS_SECRET');
    }
    this.assertProductionConfig();
  }

  /**
   * Settings whose defaults are correct locally and wrong in production, where
   * being wrong is silent.
   *
   * Everything here has a schema default, so a missing variable does not fail
   * validation — the service starts, reports healthy, and behaves incorrectly.
   * That is a worse outcome than not starting, because the wrongness is only
   * visible from outside: real payments landing in a sandbox, every browser
   * origin rejected, the whole store running on a per-process cache with no
   * background queues.
   *
   * Deliberately only fatal where the default is certainly wrong in production.
   * Anything a deployment could legitimately choose to leave unset warns
   * instead.
   */
  private assertProductionConfig(): void {
    const problems: string[] = [];

    if (this.redisUrl.includes('localhost') || this.redisUrl.includes('127.0.0.1')) {
      // REDIS_URL has a localhost default, so an unset variable does not fail
      // validation. The process would fall back to an in-process Map: no shared
      // cache, no rate limiting across instances, no background jobs — while
      // /health/live stays green and nothing restarts it.
      problems.push(
        'REDIS_URL points at localhost. Set it to the Railway private-network URL ' +
          '(redis://default:<password>@redis.railway.internal:6379).',
      );
    }

    const origins = this.corsOrigins;
    if (!origins.length || origins.every((o) => o.includes('localhost'))) {
      problems.push('CORS_ORIGINS is unset or still localhost, so every browser origin is rejected.');
    }

    if (this.apiUrl.includes('localhost')) {
      problems.push('API_URL is still localhost; OAuth redirects would be built from it.');
    }

    // Sandbox credentials in production would take real customer payments to a
    // gateway that never settles them.
    const cashfreeConfigured = Boolean(this.config.get('CASHFREE_APP_ID', { infer: true }));
    if (cashfreeConfigured && this.config.get('CASHFREE_ENV', { infer: true }) !== 'production') {
      problems.push(
        'CASHFREE_ENV is not "production" while Cashfree credentials are configured — ' +
          'real orders would be charged against the sandbox gateway.',
      );
    }

    if (problems.length) {
      const detail = `  - ${problems.join('\n  - ')}`;
      // An escape hatch, because a guard added to an already-running service
      // can turn a misconfiguration into an outage the operator cannot clear
      // without a code change. Setting this is a deliberate, visible decision
      // that says so in every boot log — unlike the silent defaults it covers.
      // It does not apply to the secret checks above, which stay fatal.
      if (process.env['ALLOW_UNSAFE_PRODUCTION_CONFIG'] === 'true') {
        // eslint-disable-next-line no-console
        console.error(
          `[config] Running in production with known-unsafe configuration ` +
            `(ALLOW_UNSAFE_PRODUCTION_CONFIG=true):\n${detail}`,
        );
      } else {
        throw new Error(
          `Refusing to start in production with this configuration:\n${detail}\n` +
            `Fix these, or set ALLOW_UNSAFE_PRODUCTION_CONFIG=true to start anyway.`,
        );
      }
    }

    // Optional in the sense that the app works without them, so these must not
    // block a deploy — but silently disabled security controls deserve a line
    // in the boot log rather than a discovery during an incident.
    const warnings: string[] = [];
    if (this.config.get('CAPTCHA_PROVIDER', { infer: true }) === 'stub') {
      warnings.push('CAPTCHA_PROVIDER=stub — CAPTCHA verification accepts everything.');
    }
    if (this.config.get('VIRUS_SCAN_PROVIDER', { infer: true }) === 'stub') {
      warnings.push('VIRUS_SCAN_PROVIDER=stub — uploaded files are not scanned.');
    }
    // Read raw, matching CmsCacheInvalidationService — neither is in the schema.
    if (!process.env['WEB_URL'] && !process.env['STOREFRONT_URL']) {
      warnings.push(
        'WEB_URL/STOREFRONT_URL unset — CMS cache invalidation will POST to localhost, ' +
          'so published content stays stale on the storefront.',
      );
    }
    for (const warning of warnings) {
      // eslint-disable-next-line no-console
      console.warn(`[config] ${warning}`);
    }
  }

  get apiPort() {
    // Railway (and most PaaS) inject PORT; prefer it over API_PORT.
    const fromPlatform = Number(process.env.PORT);
    if (Number.isFinite(fromPlatform) && fromPlatform > 0) return fromPlatform;
    return this.config.get('API_PORT', { infer: true });
  }

  get apiUrl() {
    return this.config.get('API_URL', { infer: true });
  }

  get corsOrigins() {
    return this.config
      .get('CORS_ORIGINS', { infer: true })
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  }

  /**
   * Vercel team/project slugs whose preview deployments are trusted origins.
   * Empty means no vercel.app origin is trusted, which is the safe default —
   * production serves from the custom domains.
   */
  get corsVercelScopes() {
    return (this.config.get('CORS_VERCEL_SCOPE', { infer: true }) ?? '')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  }

  /** Localhost is a legitimate dev origin and a liability in production. */
  get corsAllowLocalhost() {
    return this.nodeEnv !== 'production';
  }

  /** Cookie domain for cross-subdomain sharing. Set `COOKIE_DOMAIN=.khilonajunction.com` in prod. */
  get cookieDomain(): string | undefined {
    return this.config.get('COOKIE_DOMAIN', { infer: true });
  }

  get r2() {
    return {
      accountId: this.config.get('R2_ACCOUNT_ID', { infer: true }),
      accessKeyId: this.config.get('R2_ACCESS_KEY_ID', { infer: true }),
      secretAccessKey: this.config.get('R2_SECRET_ACCESS_KEY', { infer: true }),
      bucketName: this.config.get('R2_BUCKET_NAME', { infer: true }),
      publicUrl: this.config.get('R2_PUBLIC_URL', { infer: true }),
    };
  }

  get cashfree() {
    return {
      appId: this.config.get('CASHFREE_APP_ID', { infer: true }),
      secretKey: this.config.get('CASHFREE_SECRET_KEY', { infer: true }),
      env: this.config.get('CASHFREE_ENV', { infer: true }),
      webhookSecret: this.config.get('CASHFREE_WEBHOOK_SECRET', { infer: true }),
      baseUrl:
        this.config.get('CASHFREE_ENV', { infer: true }) === 'production'
          ? 'https://api.cashfree.com/pg'
          : 'https://sandbox.cashfree.com/pg',
    };
  }

  get shiprocket() {
    return {
      email: this.config.get('SHIPROCKET_EMAIL', { infer: true }),
      password: this.config.get('SHIPROCKET_PASSWORD', { infer: true }),
      webhookSecret: this.config.get('SHIPROCKET_WEBHOOK_SECRET', { infer: true }),
      pickupLocation: this.config.get('SHIPROCKET_PICKUP_LOCATION', { infer: true }),
      pickupPincode: this.config.get('SHIPROCKET_PICKUP_PINCODE', { infer: true }),
      baseUrl: 'https://apiv2.shiprocket.in/v1/external',
    };
  }

  get amazonShipping() {
    const env = this.config.get('AMAZON_SHIPPING_ENV', { infer: true });
    const override = this.config.get('AMAZON_SHIPPING_BASE_URL', { infer: true });
    return {
      clientId: this.config.get('AMAZON_SHIPPING_CLIENT_ID', { infer: true }),
      clientSecret: this.config.get('AMAZON_SHIPPING_CLIENT_SECRET', { infer: true }),
      refreshToken: this.config.get('AMAZON_SHIPPING_REFRESH_TOKEN', { infer: true }),
      env,
      lwaUrl: this.config.get('AMAZON_SHIPPING_LWA_URL', { infer: true }),
      businessId: this.config.get('AMAZON_SHIPPING_BUSINESS_ID', { infer: true }),
      // India sellers sit on Amazon's EU SP-API region, but Amazon's Shipping v2
      // FAQ lists only the EU and NA hosts and names no India host, so this
      // default is UNVERIFIED. Set AMAZON_SHIPPING_BASE_URL if Amazon says otherwise.
      baseUrl:
        override ??
        (env === 'production'
          ? 'https://sellingpartnerapi-eu.amazon.com'
          : 'https://sandbox.sellingpartnerapi-eu.amazon.com'),
      baseUrlIsDefault: !override,
    };
  }

  get resend() {
    const fromEmail = this.config.get('RESEND_FROM_EMAIL', { infer: true });
    return {
      apiKey: this.config.get('RESEND_API_KEY', { infer: true }),
      fromEmail,
      /** Branded "Display Name <email>" form for the Resend `from` field. */
      fromAddress: `Khilona Junction <${fromEmail}>`,
    };
  }

  /** Post-delivery review request emails (see ReviewRequestService). */
  get reviewRequests() {
    const raw = String(this.config.get('REVIEW_REQUESTS_ENABLED', { infer: true }) ?? '').trim().toLowerCase();
    return {
      enabled: raw === 'true' || raw === '1',
      delayDays: this.config.get('REVIEW_REQUEST_DELAY_DAYS', { infer: true }) ?? 3,
    };
  }

  get openai() {
    return {
      apiKey: this.config.get('OPENAI_API_KEY', { infer: true }),
      model: this.config.get('OPENAI_MODEL', { infer: true }),
    };
  }

  get ai() {
    const allowStubRaw = this.config.get('AI_ALLOW_STUB', { infer: true });
    const strictRaw = this.config.get('AI_STRICT_SECURITY', { infer: true });
    const cacheRaw = this.config.get('AI_CACHE_ENABLED', { infer: true });
    const allowStub =
      allowStubRaw === undefined
        ? !this.isProduction
        : allowStubRaw === 'true' || allowStubRaw === '1';
    const strictSecurity = strictRaw === 'true' || strictRaw === '1';
    const cacheEnabled =
      cacheRaw === undefined ? true : cacheRaw === 'true' || cacheRaw === '1';
    const streamRaw = this.config.get('AI_STREAM_ENABLED', { infer: true });
    const streamEnabled =
      streamRaw === undefined ? true : streamRaw === 'true' || streamRaw === '1';
    const googleApiKey = this.config.get('GOOGLE_API_KEY', { infer: true });
    const geminiApiKey =
      googleApiKey ?? this.config.get('GEMINI_API_KEY', { infer: true });
    const geminiFastModel = this.config.get('GEMINI_FAST_MODEL', { infer: true });
    const legacyGeminiModel = this.config.get('GEMINI_MODEL', { infer: true });
    const geminiSmartModel =
      this.config.get('GEMINI_SMART_MODEL', { infer: true }) ||
      legacyGeminiModel ||
      'gemini-3.6-flash';
    // Global kill switch: AI_ENABLED=false|0|off blocks every gateway call.
    const enabledRaw = String(this.config.get('AI_ENABLED', { infer: true }) ?? '')
      .trim()
      .toLowerCase();
    const flag = (key: 'AI_PRODUCT_COMPLETE_LIVE_WRITES' | 'AI_CLAUDE_ENABLED' | 'AI_CLAUDE_AUTO_DRAFT') => {
      const raw = String(this.config.get(key, { infer: true }) ?? '').trim().toLowerCase();
      return raw === 'true' || raw === '1';
    };
    const anthropicApiKey = this.config.get('ANTHROPIC_API_KEY', { infer: true });
    return {
      enabled: !['false', '0', 'off'].includes(enabledRaw),
      productCompleteLiveWrites: flag('AI_PRODUCT_COMPLETE_LIVE_WRITES'),
      anthropicApiKey,
      claudeEnabled: flag('AI_CLAUDE_ENABLED') && Boolean(anthropicApiKey),
      claudeContentModel: this.config.get('CLAUDE_CONTENT_MODEL', { infer: true }),
      claudeVisionModel: this.config.get('CLAUDE_VISION_MODEL', { infer: true }),
      claudeJudgeModel: this.config.get('CLAUDE_JUDGE_MODEL', { infer: true }),
      claudeBudgetUsd: this.config.get('AI_CLAUDE_BUDGET_USD', { infer: true }),
      altModel: this.config.get('CLAUDE_MODEL', { infer: true }),
      altEffort: this.config.get('CLAUDE_EFFORT', { infer: true }),
      altProvider: this.config.get('ALT_AI_PROVIDER', { infer: true }),
      /** ALT_AI_PROVIDER=off is the alt-text kill switch; the provider itself comes from the admin selection. */
      altEnabled: this.config.get('ALT_AI_PROVIDER', { infer: true }) !== 'off',
      openaiTasks: buildOpenAiTasks({
        OPENAI_MODEL: this.config.get('OPENAI_MODEL', { infer: true }),
        OPENAI_REASONING_EFFORT: this.config.get('OPENAI_REASONING_EFFORT', { infer: true }),
        OPENAI_ALT_MODEL: this.config.get('OPENAI_ALT_MODEL', { infer: true }),
        OPENAI_ALT_EFFORT: this.config.get('OPENAI_ALT_EFFORT', { infer: true }),
        OPENAI_SEO_MODEL: this.config.get('OPENAI_SEO_MODEL', { infer: true }),
        OPENAI_SEO_EFFORT: this.config.get('OPENAI_SEO_EFFORT', { infer: true }),
        OPENAI_CONTENT_MODEL: this.config.get('OPENAI_CONTENT_MODEL', { infer: true }),
        OPENAI_CONTENT_EFFORT: this.config.get('OPENAI_CONTENT_EFFORT', { infer: true }),
        OPENAI_LONGFORM_MODEL: this.config.get('OPENAI_LONGFORM_MODEL', { infer: true }),
        OPENAI_LONGFORM_EFFORT: this.config.get('OPENAI_LONGFORM_EFFORT', { infer: true }),
      }),
      openaiVisionDetail: this.config.get('OPENAI_VISION_DETAIL', { infer: true }),
      openaiBudgetUsd: this.config.get('AI_OPENAI_BUDGET_USD', { infer: true }) ?? null,
      altOpenaiBudgetUsd: this.config.get('ALT_OPENAI_BUDGET_USD', { infer: true }) ?? null,
      openaiPricesJson: this.config.get('AI_OPENAI_PRICES', { infer: true }),
      altBudgetUsd: this.config.get('ALT_AI_BUDGET_USD', { infer: true }),
      altConcurrency: this.config.get('ALT_AI_CONCURRENCY', { infer: true }),
      claudeAutoDraft: flag('AI_CLAUDE_AUTO_DRAFT'),
      claudeAutoDraftDailyLimit: this.config.get('AI_CLAUDE_AUTO_DRAFT_DAILY_LIMIT', { infer: true }),
      openaiApiKey: this.config.get('OPENAI_API_KEY', { infer: true }),
      openaiModel: this.config.get('OPENAI_MODEL', { infer: true }),
      openaiReasoningEffort: this.config.get('OPENAI_REASONING_EFFORT', { infer: true }),
      openaiEnabled: Boolean(this.config.get('OPENAI_API_KEY', { infer: true })),
      geminiApiKey,
      /** Alias of smart model for backward compatibility with older call sites. */
      geminiModel: geminiSmartModel,
      geminiFastModel,
      geminiSmartModel,
      geminiFallbackModel: this.config.get('GEMINI_FALLBACK_MODEL', { infer: true }),
      geminiEnabled: Boolean(geminiApiKey),
      defaultProvider: this.config.get('AI_DEFAULT_PROVIDER', { infer: true }),
      allowStub,
      maxRetries: this.config.get('AI_MAX_RETRIES', { infer: true }),
      strictSecurity,
      cacheEnabled,
      cacheTtlSeconds: this.config.get('AI_CACHE_TTL_SECONDS', { infer: true }),
      streamEnabled,
      jobConcurrency: this.config.get('AI_JOB_CONCURRENCY', { infer: true }),
      maxConcurrent: this.config.get('AI_MAX_CONCURRENT', { infer: true }),
    };
  }

  get databasePoolMax() {
    return this.config.get('DATABASE_POOL_MAX', { infer: true });
  }

  get throttleTtlMs() {
    return this.config.get('THROTTLE_TTL_MS', { infer: true });
  }

  get throttleLimit() {
    return this.config.get('THROTTLE_LIMIT', { infer: true });
  }

  get storefrontRenderKey(): string | undefined {
    return this.config.get('STOREFRONT_RENDER_KEY', { infer: true });
  }

  get httpRequestTimeoutMs() {
    return this.config.get('HTTP_REQUEST_TIMEOUT_MS', { infer: true });
  }

  /** Audiences accepted for native ID-token sign-in. Client ids are public identifiers, not secrets. */
  get nativeOAuth() {
    const split = (v?: string) =>
      (v ?? '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
    return {
      googleClientIds: [
        ...split(this.config.get('OAUTH_GOOGLE_IOS_CLIENT_ID', { infer: true })),
        ...split(this.config.get('OAUTH_GOOGLE_ANDROID_CLIENT_ID', { infer: true })),
        // The web client id is also accepted: Google's Android SDK issues ID
        // tokens with the *web* client id as audience when configured that way.
        ...split(this.config.get('OAUTH_GOOGLE_CLIENT_ID', { infer: true })),
      ],
      appleAudiences: [
        ...split(this.config.get('OAUTH_APPLE_BUNDLE_ID', { infer: true })),
        ...split(this.config.get('OAUTH_APPLE_CLIENT_ID', { infer: true })),
      ],
    };
  }

  get mobile() {
    return {
      minSupportedBuild: this.config.get('MOBILE_MIN_SUPPORTED_BUILD', { infer: true }) ?? 0,
      latestBuild: this.config.get('MOBILE_LATEST_BUILD', { infer: true }) ?? 0,
      androidStoreUrl: this.config.get('MOBILE_ANDROID_STORE_URL', { infer: true }) ?? null,
      iosStoreUrl: this.config.get('MOBILE_IOS_STORE_URL', { infer: true }) ?? null,
    };
  }

  get oauth() {
    return {
      google: {
        clientId: this.config.get('OAUTH_GOOGLE_CLIENT_ID', { infer: true }),
        clientSecret: this.config.get('OAUTH_GOOGLE_CLIENT_SECRET', { infer: true }),
      },
      apple: {
        clientId: this.config.get('OAUTH_APPLE_CLIENT_ID', { infer: true }),
        clientSecret: this.config.get('OAUTH_APPLE_CLIENT_SECRET', { infer: true }),
      },
      facebook: {
        clientId: this.config.get('OAUTH_FACEBOOK_CLIENT_ID', { infer: true }),
        clientSecret: this.config.get('OAUTH_FACEBOOK_CLIENT_SECRET', { infer: true }),
      },
      github: {
        clientId: this.config.get('OAUTH_GITHUB_CLIENT_ID', { infer: true }),
        clientSecret: this.config.get('OAUTH_GITHUB_CLIENT_SECRET', { infer: true }),
      },
      redirectBaseUrl:
        this.config.get('OAUTH_REDIRECT_BASE_URL', { infer: true }) ?? this.apiUrl,
    };
  }

  get fieldEncryptionKey() {
    return (
      this.config.get('FIELD_ENCRYPTION_KEY', { infer: true }) ??
      this.jwtAccessSecret.slice(0, 64)
    );
  }

  get apiSigningSecret() {
    return this.config.get('API_SIGNING_SECRET', { infer: true }) ?? this.jwtAccessSecret;
  }

  get captcha() {
    return {
      provider: this.config.get('CAPTCHA_PROVIDER', { infer: true }),
      secretKey: this.config.get('CAPTCHA_SECRET_KEY', { infer: true }),
      siteKey: this.config.get('CAPTCHA_SITE_KEY', { infer: true }),
    };
  }

  get virusScan() {
    return {
      provider: this.config.get('VIRUS_SCAN_PROVIDER', { infer: true }),
      clamavHost: this.config.get('CLAMAV_HOST', { infer: true }),
      clamavPort: this.config.get('CLAMAV_PORT', { infer: true }) ?? 3310,
      cloudUrl: this.config.get('VIRUS_SCAN_CLOUD_URL', { infer: true }),
      cloudApiKey: this.config.get('VIRUS_SCAN_CLOUD_API_KEY', { infer: true }),
    };
  }

  get securityAlerts() {
    return {
      slackWebhookUrl: this.config.get('SECURITY_SLACK_WEBHOOK_URL', { infer: true }),
      webhookUrl: this.config.get('SECURITY_ALERT_WEBHOOK_URL', { infer: true }),
    };
  }

  get webAppUrl() {
    return this.config.get('WEB_APP_URL', { infer: true }) ?? 'http://localhost:3000';
  }

  /**
   * Where invitation / password-reset links point. Falls back to the first
   * configured CORS origin that isn't the storefront, then to the local admin
   * dev port, so a deployment that forgets `ADMIN_APP_URL` still sends links
   * somewhere plausible rather than to the customer site.
   */
  /** Present only while the first-Super-Admin bootstrap is intended to be possible. */
  get adminBootstrapToken(): string | undefined {
    return this.config.get('ADMIN_BOOTSTRAP_TOKEN', { infer: true });
  }

  get adminAppUrl(): string {
    const configured = this.config.get('ADMIN_APP_URL', { infer: true });
    if (configured) return configured.replace(/\/$/, '');
    const web = this.webAppUrl.replace(/\/$/, '');
    const candidate = this.corsOrigins.find((o) => o.replace(/\/$/, '') !== web);
    return (candidate ?? 'http://localhost:3002').replace(/\/$/, '');
  }
}
