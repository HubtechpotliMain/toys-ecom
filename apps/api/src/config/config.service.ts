import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from './env.schema';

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

  get queueMode(): 'critical' | 'all' {
    return this.config.get('QUEUE_MODE', { infer: true }) ?? 'critical';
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

  get jwtAdminSecret() {
    return this.config.get('JWT_ADMIN_SECRET', { infer: true }) ?? this.jwtAccessSecret;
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

  get resend() {
    const fromEmail = this.config.get('RESEND_FROM_EMAIL', { infer: true });
    return {
      apiKey: this.config.get('RESEND_API_KEY', { infer: true }),
      fromEmail,
      /** Branded "Display Name <email>" form for the Resend `from` field. */
      fromAddress: `Khilona Junction <${fromEmail}>`,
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
    return {
      openaiApiKey: this.config.get('OPENAI_API_KEY', { infer: true }),
      openaiModel: this.config.get('OPENAI_MODEL', { infer: true }),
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

  get httpRequestTimeoutMs() {
    return this.config.get('HTTP_REQUEST_TIMEOUT_MS', { infer: true });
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
}
