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
    return this.config.get('MEILISEARCH_HOST', { infer: true });
  }

  get meilisearchApiKey() {
    return this.config.get('MEILISEARCH_API_KEY', { infer: true });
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
      baseUrl: 'https://apiv2.shiprocket.in/v1/external',
    };
  }

  get resend() {
    return {
      apiKey: this.config.get('RESEND_API_KEY', { infer: true }),
      fromEmail: this.config.get('RESEND_FROM_EMAIL', { infer: true }),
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
    return {
      openaiApiKey: this.config.get('OPENAI_API_KEY', { infer: true }),
      openaiModel: this.config.get('OPENAI_MODEL', { infer: true }),
      openaiEnabled: Boolean(this.config.get('OPENAI_API_KEY', { infer: true })),
      defaultProvider: this.config.get('AI_DEFAULT_PROVIDER', { infer: true }),
      allowStub,
      maxRetries: this.config.get('AI_MAX_RETRIES', { infer: true }),
      strictSecurity,
      cacheEnabled,
      cacheTtlSeconds: this.config.get('AI_CACHE_TTL_SECONDS', { infer: true }),
      streamEnabled,
      jobConcurrency: this.config.get('AI_JOB_CONCURRENCY', { infer: true }),
    };
  }
}
