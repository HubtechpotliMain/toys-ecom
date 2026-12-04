import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  DATABASE_URL: z.string().url().or(z.string().startsWith('postgresql://')),
  REDIS_URL: z.string().default('redis://localhost:6379'),
  /** Optional — empty / unset disables Meilisearch (DB search fallback). No localhost default in prod. */
  MEILISEARCH_HOST: z.string().optional().default(''),
  MEILISEARCH_API_KEY: z.string().optional().default(''),
  MEILI_HOST: z.string().optional(),
  MEILI_MASTER_KEY: z.string().optional(),
  SEARCH_ENABLED: z.string().optional(),
  /** Optional index-name prefix (e.g. `staging_`) so environments can share one Meilisearch. */
  MEILISEARCH_INDEX_PREFIX: z.string().regex(/^[A-Za-z0-9_-]*$/).optional(),
  /**
   * Staged-rollout flags (`common/utils/feature-flags.ts`): `off`, `on`, or the
   * percentage of visitors (0-100). Unset = on outside production, off in
   * production; the LLM-rewrite and hybrid flags stay off everywhere unless set.
   * Deliberately not validated here: a typo ("50%", "5.5") reads as OFF in
   * `parseFlagValue`. Rejecting it would stop the whole API from starting
   * over a switch whose safe position is off.
   */
  SEARCH_HINGLISH_V2: z.string().optional(),
  SEARCH_LLM_REWRITE: z.string().optional(),
  SEARCH_HYBRID: z.string().optional(),
  PLP_CONTINUOUS_SCROLL: z.string().optional(),
  HOME_FEED_ENABLED: z.string().optional(),
  QUEUE_ENABLED: z.string().optional(),
  /**
   * Which queues this instance runs *workers* for. Producers always exist for
   * every declared queue, so enqueueing can never silently drop a job.
   * `critical` = email+search-sync+ai only; `all` = every queue.
   */
  QUEUE_MODE: z.enum(['critical', 'all']).default('all'),
  /**
   * Whether this process serves HTTP, drains queues, or both.
   * `api`    — produces jobs, runs no workers (pair with a worker service)
   * `worker` — drains queues; HTTP is still up for health checks
   * `all`    — single-process deployment (the default)
   */
  QUEUE_ROLE: z.enum(['api', 'worker', 'all']).default('all'),
  /** Overrides each worker's per-queue concurrency. Keep low on a shared API instance. */
  QUEUE_CONCURRENCY: z.coerce.number().int().min(1).max(50).optional(),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_REFRESH_SECRET: z.string().min(32),
  JWT_ACCESS_EXPIRES_IN: z.string().default('15m'),
  JWT_REFRESH_EXPIRES_IN: z.string().default('7d'),
  /**
   * Required in production — see `AppConfigService.assertProductionSecrets()`.
   * Optional in the schema only so local development can boot without it.
   */
  JWT_ADMIN_SECRET: z.string().min(32).optional(),
  /** Optional override for TOTP-secret encryption; derived from the admin secret when unset. */
  ADMIN_ENCRYPTION_KEY: z.string().min(32).optional(),
  /** Origin of the admin panel — used to build invitation and password-reset links. */
  ADMIN_APP_URL: z.string().url().optional(),
  /**
   * Enables the one-time first-Super-Admin bootstrap endpoint. Unset it again
   * once the first account exists — the endpoint refuses to run either way, but
   * an unused secret in the environment is an unnecessary liability.
   */
  ADMIN_BOOTSTRAP_TOKEN: z.string().min(24).optional(),
  API_PORT: z.coerce.number().default(3001),
  API_URL: z.string().url().default('http://localhost:3001'),
  CORS_ORIGINS: z.string().default('http://localhost:3000,http://localhost:3002'),
  /** Vercel team/project slugs whose preview deployments are trusted CORS origins. */
  CORS_VERCEL_SCOPE: z.string().optional(),
  /** Cookie domain for cross-subdomain auth (e.g. `.khilonajunction.com`). Omit in local dev. */
  COOKIE_DOMAIN: z.string().optional(),
  R2_ACCOUNT_ID: z.string().optional(),
  R2_ACCESS_KEY_ID: z.string().optional(),
  R2_SECRET_ACCESS_KEY: z.string().optional(),
  R2_BUCKET_NAME: z.string().default('toy-ecom-media'),
  R2_PUBLIC_URL: z.string().optional(),
  CASHFREE_APP_ID: z.string().optional(),
  CASHFREE_SECRET_KEY: z.string().optional(),
  CASHFREE_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  CASHFREE_WEBHOOK_SECRET: z.string().optional(),
  SHIPROCKET_EMAIL: z.string().optional(),
  SHIPROCKET_PASSWORD: z.string().optional(),
  SHIPROCKET_WEBHOOK_SECRET: z.string().optional(),
  /**
   * Shiprocket pickup location NICKNAME, exactly as it appears under
   * Settings → Company → Pickup Addresses in the Shiprocket dashboard.
   *
   * Deliberately has no default. It previously defaulted to 'Primary', so an
   * unset variable did not fail loudly — it silently shipped a guessed nickname
   * to Shiprocket, which rejected every order with "Wrong Pickup location
   * entered". Unset is now an honest "not configured": the resolver validates
   * against the account's real list and, if the account has exactly one active
   * pickup address, uses that.
   */
  SHIPROCKET_PICKUP_LOCATION: z.string().optional(),
  /** Warehouse/pickup pincode used for rate/serviceability queries. */
  SHIPROCKET_PICKUP_PINCODE: z.string().default('110001'),
  /**
   * Amazon Shipping (India) — direct Shipping API v2 via Login-with-Amazon.
   * All optional: with none set the provider reports "not configured" and the
   * platform keeps shipping through Shiprocket. See docs/shipping/ENVIRONMENT_VARIABLES.md.
   */
  AMAZON_SHIPPING_CLIENT_ID: z.string().optional(),
  AMAZON_SHIPPING_CLIENT_SECRET: z.string().optional(),
  AMAZON_SHIPPING_REFRESH_TOKEN: z.string().optional(),
  /** Defaults to sandbox so production can never be reached by omission. */
  AMAZON_SHIPPING_ENV: z.enum(['sandbox', 'production']).default('sandbox'),
  /** Override only if Amazon gives your account a different host. Defaults are UNVERIFIED for India. */
  AMAZON_SHIPPING_BASE_URL: z.string().url().optional(),
  AMAZON_SHIPPING_LWA_URL: z.string().url().default('https://api.amazon.com/auth/o2/token'),
  AMAZON_SHIPPING_BUSINESS_ID: z.string().default('AmazonShipping_IN'),
  RESEND_API_KEY: z.string().optional(),
  RESEND_FROM_EMAIL: z.string().email().default('no-reply@khilonajunction.com'),
  OPENAI_API_KEY: z.string().optional(),
  /** Customer chat, gift finder, translation, marketing, and the admin product_complete task. Unchanged default; production sets it. */
  OPENAI_MODEL: z.string().default('gpt-4o-mini'),
  GEMINI_API_KEY: z.string().optional(),
  GOOGLE_API_KEY: z.string().optional(),
  /** @deprecated Prefer GEMINI_SMART_MODEL — still accepted as smart-tier override. */
  GEMINI_MODEL: z.string().optional(),
  /** High-volume content / SEO / tags / FAQ / translation (~80–90%). */
  GEMINI_FAST_MODEL: z.string().default('gemini-3.5-flash'),
  /** Customer chat / gift finder / recommendations / complex reasoning (~10–20%). */
  GEMINI_SMART_MODEL: z.string().default('gemini-3.6-flash'),
  /** Used when fast/smart return 404 / NOT_FOUND / MODEL_NOT_FOUND. */
  GEMINI_FALLBACK_MODEL: z.string().default('gemini-3.5-flash-lite'),
  AI_DEFAULT_PROVIDER: z.enum(['openai', 'gemini', 'claude', 'deepseek', 'openrouter', 'stub']).default('openai'),
  AI_ENABLED: z.string().optional(),
  /**
   * The wizard's "Generate All Content / Description / Highlights / FAQ / Specs /
   * Attributes / Title" job writes straight to the live product with no review
   * and replaces the whole specification table. Off unless set to true.
   */
  AI_PRODUCT_COMPLETE_LIVE_WRITES: z.string().optional(),
  /** Anthropic API key. Claude is used only when this is set AND AI_CLAUDE_ENABLED=true. */
  ANTHROPIC_API_KEY: z.string().optional(),
  AI_CLAUDE_ENABLED: z.string().optional(),
  /** Writes product content packs (titles, descriptions, FAQs). */
  CLAUDE_CONTENT_MODEL: z.string().default('claude-sonnet-5-5'),
  /** Image description / alt text, and the fact-check pass. */
  CLAUDE_VISION_MODEL: z.string().default('claude-sonnet-5-5'),
  CLAUDE_JUDGE_MODEL: z.string().default('claude-sonnet-5-5'),
  /** Hard cap on recorded Claude spend in USD; requests are refused once it is reached. */
  AI_CLAUDE_BUDGET_USD: z.coerce.number().min(0).max(10000).default(90),
  /** Image alt text (one request per product gallery). The best vision model by default. */
  CLAUDE_MODEL: z.string().default('claude-opus-5-5'),
  /** output_config.effort for alt-text requests. Opus 5.5 always thinks; effort is the only control. */
  CLAUDE_EFFORT: z.enum(['low', 'medium', 'high', 'xhigh', 'max']).default('medium'),
  /**
   * Kill switch for image alt text: `off` stops generation whatever the admin
   * selection says. Any other value means on; the provider is chosen in Admin →
   * AI → AI Settings (`claude` / `openai` are accepted from older deployments).
   */
  ALT_AI_PROVIDER: z.enum(['claude', 'openai', 'on', 'off']).default('on'),
  /** Hard cap on recorded Claude spend for image work (module=image), in USD. */
  ALT_AI_BUDGET_USD: z.coerce.number().min(0).max(10000).default(80),
  /** Products processed in parallel inside one bulk alt-text job. */
  ALT_AI_CONCURRENCY: z.coerce.number().int().min(1).max(8).default(3),
  /** Draft content automatically for a new product with a thin description. Off unless set to true. Drafts only. */
  AI_CLAUDE_AUTO_DRAFT: z.string().optional(),
  /** Most products auto-drafted per day, whatever the budget. */
  AI_CLAUDE_AUTO_DRAFT_DAILY_LIMIT: z.coerce.number().int().min(0).max(500).default(25),
  /** Email registered buyers a review request after delivery. Off unless set to true. */
  REVIEW_REQUESTS_ENABLED: z.string().optional(),
  /** Days after delivery before the request is sent. */
  REVIEW_REQUEST_DELAY_DAYS: z.coerce.number().int().min(1).max(30).default(3),
  /** none|low|medium|high|xhigh|max — only sent to non-legacy OpenAI models. */
  OPENAI_REASONING_EFFORT: z.enum(['none', 'low', 'medium', 'high', 'xhigh', 'max']).default('none'),
  /** Per-task OpenAI models and reasoning effort; validated in config/openai-tasks.ts. */
  OPENAI_ALT_MODEL: z.string().default('gpt-6.1-terra'),
  OPENAI_ALT_EFFORT: z.enum(['none', 'low', 'medium', 'high', 'xhigh', 'max']).default('low'),
  OPENAI_SEO_MODEL: z.string().default('gpt-6.2-sol'),
  OPENAI_SEO_EFFORT: z.enum(['none', 'low', 'medium', 'high', 'xhigh', 'max']).default('low'),
  OPENAI_CONTENT_MODEL: z.string().default('gpt-6.2-sol'),
  OPENAI_CONTENT_EFFORT: z.enum(['none', 'low', 'medium', 'high', 'xhigh', 'max']).default('medium'),
  OPENAI_LONGFORM_MODEL: z.string().default('gpt-6.2-astra'),
  OPENAI_LONGFORM_EFFORT: z.enum(['none', 'low', 'medium', 'high', 'xhigh', 'max']).default('medium'),
  /** Vision detail for alt-text photos sent to OpenAI. */
  OPENAI_VISION_DETAIL: z.enum(['low', 'high', 'auto', 'original']).default('high'),
  /** Spend caps on recorded OpenAI cost in USD (all structured work / image work). Unset = no cap. */
  AI_OPENAI_BUDGET_USD: z.coerce.number().min(0).max(10000).optional(),
  ALT_OPENAI_BUDGET_USD: z.coerce.number().min(0).max(10000).optional(),
  /** Optional JSON price overrides, USD per 1M tokens: {"gpt-6.2-sol":{"input":2,"cachedInput":0.1,"output":10}}. */
  AI_OPENAI_PRICES: z.string().optional(),
  AI_ALLOW_STUB: z.string().optional(),
  AI_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  AI_STRICT_SECURITY: z.string().optional(),
  AI_CACHE_ENABLED: z.string().optional(),
  AI_CACHE_TTL_SECONDS: z.coerce.number().int().min(0).max(86400).default(3600),
  AI_STREAM_ENABLED: z.string().optional(),
  AI_JOB_CONCURRENCY: z.coerce.number().int().min(1).max(10).default(2),
  AI_MAX_CONCURRENT: z.coerce.number().int().min(1).max(50).default(12),
  DATABASE_POOL_MAX: z.coerce.number().int().min(1).max(100).default(10),
  THROTTLE_TTL_MS: z.coerce.number().int().min(1000).max(3_600_000).default(60_000),
  THROTTLE_LIMIT: z.coerce.number().int().min(10).max(10_000).default(300),
  // Shared secret the storefront's server-side renders send so they are not
  // rate-limited as one anonymous shopper per Vercel egress IP. Unset = off.
  STOREFRONT_RENDER_KEY: z.string().min(32).optional(),

  // Google SEO data (read-only). Each is optional; an unset source reports "not configured".
  /** Service-account key file: the raw JSON, or base64 of it. */
  GOOGLE_SERVICE_ACCOUNT_JSON: z.string().optional(),
  /** Search Console property, e.g. sc-domain:example.com or https://www.example.com/ */
  GSC_SITE_URL: z.string().optional(),
  /** GA4 property id (digits only). */
  GA4_PROPERTY_ID: z.string().optional(),
  PAGESPEED_API_KEY: z.string().optional(),
  HTTP_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(5_000).max(300_000).default(30_000),
  // Document 018 — Security platform
  OAUTH_GOOGLE_CLIENT_ID: z.string().optional(),
  OAUTH_GOOGLE_CLIENT_SECRET: z.string().optional(),
  OAUTH_APPLE_CLIENT_ID: z.string().optional(),
  OAUTH_APPLE_CLIENT_SECRET: z.string().optional(),
  OAUTH_FACEBOOK_CLIENT_ID: z.string().optional(),
  OAUTH_FACEBOOK_CLIENT_SECRET: z.string().optional(),
  OAUTH_GITHUB_CLIENT_ID: z.string().optional(),
  OAUTH_GITHUB_CLIENT_SECRET: z.string().optional(),
  OAUTH_REDIRECT_BASE_URL: z.string().url().optional(),
  FIELD_ENCRYPTION_KEY: z.string().min(32).optional(),
  API_SIGNING_SECRET: z.string().min(16).optional(),
  CAPTCHA_PROVIDER: z.enum(['stub', 'turnstile', 'recaptcha', 'hcaptcha']).default('stub'),
  CAPTCHA_SECRET_KEY: z.string().optional(),
  CAPTCHA_SITE_KEY: z.string().optional(),
  CLAMAV_HOST: z.string().optional(),
  CLAMAV_PORT: z.coerce.number().optional(),
  VIRUS_SCAN_PROVIDER: z.enum(['stub', 'clamav', 'cloud']).default('stub'),
  VIRUS_SCAN_CLOUD_URL: z.string().url().optional(),
  VIRUS_SCAN_CLOUD_API_KEY: z.string().optional(),
  SECURITY_SLACK_WEBHOOK_URL: z.string().url().optional(),
  SECURITY_ALERT_WEBHOOK_URL: z.string().url().optional(),
  WEB_APP_URL: z.string().url().optional(),
  OPS_ENVIRONMENT: z
    .enum(['local', 'development', 'testing', 'staging', 'production', 'preview'])
    .default('local'),
  OPS_ALERT_WEBHOOK_URL: z.string().url().optional(),
  /**
   * Register permission slugs that routes enforce but `admin_permissions` does
   * not yet list, so they can be granted at all. Adds catalog rows only — never
   * grants anything to a role. Set to 'false' to curate the catalog by hand.
   */
  RBAC_SYNC_PERMISSIONS: z.string().optional(),
  // ── Mobile app (docs/mobile/01-mobile-architecture.md §17) ──────────────
  /** Google OAuth client ids the iOS / Android apps mint ID tokens for (comma-separated allowed). */
  OAUTH_GOOGLE_IOS_CLIENT_ID: z.string().optional(),
  OAUTH_GOOGLE_ANDROID_CLIENT_ID: z.string().optional(),
  /** Sign in with Apple audience — the iOS bundle id (and Services id for web, if any). */
  OAUTH_APPLE_BUNDLE_ID: z.string().optional(),
  /** Lowest app build allowed to keep using the API; older builds are shown a forced-update screen. */
  MOBILE_MIN_SUPPORTED_BUILD: z.coerce.number().int().min(0).default(0),
  /** Newest build available in the stores (for the optional "update available" prompt). */
  MOBILE_LATEST_BUILD: z.coerce.number().int().min(0).default(0),
  MOBILE_ANDROID_STORE_URL: z.string().url().optional(),
  MOBILE_IOS_STORE_URL: z.string().url().optional(),
  SENTRY_DSN: z.string().optional(),
  SENTRY_TRACES_SAMPLE_RATE: z.coerce.number().min(0).max(1).optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(config: Record<string, unknown>): Env {
  const result = envSchema.safeParse(config);
  if (!result.success) {
    const messages = result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`);
    throw new Error(`Environment validation failed:\n${messages.join('\n')}`);
  }
  return result.data;
}
