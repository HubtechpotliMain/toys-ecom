import { describe, expect, it } from 'vitest';
import {
  backoffDelayMs,
  classifyAiError,
  parseRetryAfterMs,
} from '../src/modules/ai/providers/failover.utils';
import { AiCircuitBreaker } from '../src/modules/ai/gateway/ai-circuit-breaker';
import { buildSeoFindings } from '../src/modules/seo/engines/seo-control-center.service';

// Shape of the real production message (Oct 2026), minus nothing relevant.
const FREE_TIER =
  'You exceeded your current quota, please check your plan and billing details. * Quota exceeded for metric: generativelanguage.googleapis.com/generate_content_free_tier_requests, limit: 20, model: gemini-3.6-flash, description: Generate content requests per day limit exceeded on Free Tier.\nPlease retry in 1h33m49.860087551s. (model=gemini-3.5-flash)';

describe('classifyAiError', () => {
  it('classifies the production free-tier message as a permanent daily quota error', () => {
    const c = classifyAiError(new Error(FREE_TIER));
    expect(c).toMatchObject({ kind: 'quota_daily', permanent: true, retryable: false, freeTier: true });
    expect(c.retryAfterMs).toBe(5_629_860); // 1h33m49.86s
  });

  it('separates transient, auth, model and request errors', () => {
    expect(classifyAiError(new Error('This model is currently experiencing high demand')).retryable).toBe(true);
    expect(classifyAiError(new Error('The service is currently unavailable.')).kind).toBe('overloaded');
    expect(classifyAiError(new Error('Gemini request timed out after 60s')).kind).toBe('timeout');
    expect(classifyAiError(new Error('Your project has been denied access.')).kind).toBe('auth');
    expect(classifyAiError(new Error('models/gemini-2.5-flash is no longer available to new users')).kind).toBe('model_not_found');
    expect(classifyAiError(new Error('429 Too Many Requests')).kind).toBe('rate_limit');
    expect(classifyAiError(new Error('insufficient_quota: You exceeded billing')).permanent).toBe(true);
  });
});

describe('OpenAI errors', () => {
  // Regression (production 2026-10-29): a passing 429 whose text mentions billing was treated as
  // a permanent billing failure, and the circuit breaker paused OpenAI for 20+ minutes.
  const RATE_LIMIT =
    '429 Rate limit reached for gpt-4o-mini in organization org-abc on tokens per min (TPM): Limit 200000, Used 199500, Requested 3000. Please try again in 600ms. Visit https://platform.openai.com/account/rate-limits to learn more. You can increase your rate limit by adding a payment method to your account at https://platform.openai.com/account/billing.';
  const NO_CREDIT =
    '429 You exceeded your current quota, please check your plan and billing details. For more information on this error, read the docs: https://platform.openai.com/docs/guides/error-codes/api-errors. (insufficient_quota)';

  it('treats a rate limit that mentions billing as temporary and retryable', () => {
    const c = classifyAiError(new Error(RATE_LIMIT));
    expect(c).toMatchObject({ kind: 'rate_limit', retryable: true, permanent: false });
    expect(c.retryAfterMs).toBe(600);
  });

  it('still treats genuinely exhausted credit as permanent', () => {
    expect(classifyAiError(new Error(NO_CREDIT))).toMatchObject({ permanent: true, retryable: false });
    expect(classifyAiError(new Error('Billing hard limit has been reached'))).toMatchObject({ kind: 'billing', permanent: true });
  });

  it('does not mistake ordinary words for billing problems', () => {
    expect(classifyAiError(new Error('Could not credit the image to the right product')).permanent).toBe(false);
  });

  it('parses OpenAI-style retry hints', () => {
    expect(parseRetryAfterMs('Please try again in 600ms.')).toBe(600);
    expect(parseRetryAfterMs('Please try again in 6.5s.')).toBe(6500);
    expect(parseRetryAfterMs('try again in 1m30s')).toBe(90_000);
  });
});

describe('retry timing', () => {
  it('parses provider retry hints', () => {
    expect(parseRetryAfterMs('Please retry in 30s')).toBe(30_000);
    expect(parseRetryAfterMs('retry in 2m')).toBe(120_000);
    expect(parseRetryAfterMs('nothing here')).toBeUndefined();
  });

  it('backs off exponentially with jitter, capped', () => {
    expect(backoffDelayMs(1, () => 0)).toBe(250);
    expect(backoffDelayMs(1, () => 1)).toBe(500);
    expect(backoffDelayMs(3, () => 1)).toBe(2000);
    expect(backoffDelayMs(20, () => 1)).toBe(8000);
  });
});

describe('AiCircuitBreaker', () => {
  it('opens on a permanent failure, expires, and redacts keys', () => {
    let now = 1_000_000;
    const b = new AiCircuitBreaker(() => now);
    expect(b.check('gemini')).toBeUndefined();
    b.trip('gemini', 'quota_daily', 'quota hit key=AIzaSyABCDEFGHIJKLMNOPQRSTUV', 30 * 60_000);
    const open = b.check('gemini')!;
    expect(open.message).not.toContain('AIzaSy');
    expect(b.snapshot()).toHaveLength(1);
    now += 29 * 60_000;
    expect(b.check('gemini')).toBeDefined();
    now += 2 * 60_000;
    expect(b.check('gemini')).toBeUndefined();
  });

  it('bounds the pause between 1 minute and 6 hours', () => {
    const b = new AiCircuitBreaker(() => 0);
    expect(b.trip('a', 'quota', 'x', 1).openUntil).toBe(60_000);
    expect(b.trip('b', 'quota', 'x', 99 * 3_600_000).openUntil).toBe(6 * 3_600_000);
  });
});

describe('quota finding', () => {
  it('is critical with a billing action when the free tier is hit today', () => {
    const f = buildSeoFindings({
      publishedProducts: 1, noTitle: 0, noDescription: 0, titleTooLong: 0, titleTooShort: 0, descTooLong: 0,
      descTooShort: 0, thinContent: 0, stubText: 0, duplicateTitleGroups: 0, duplicateDescriptionGroups: 0,
      imagesChecked: 0, imagesEmptyAlt: 0, duplicateAltGroups: 0, samples: {},
      ai: {
        enabled: true, liveProviders: ['gemini'], success30d: 1, error30d: 5, quotaErrors30d: 4,
        freeTierQuotaErrors30d: 4, quotaErrors24h: 2, lastQuotaErrorAt: '2026-10-29', tokens30d: 0, cost30d: 0, topErrors: [],
      },
      jobs: { stuckPending: 0, failed: 0, pending: 0 },
    }).find((x) => x.id === 'ai-quota-errors')!;
    expect(f.severity).toBe('critical');
    expect(f.action).toContain('free tier');
    expect(f.evidence).toContain('FREE TIER');
  });
});
