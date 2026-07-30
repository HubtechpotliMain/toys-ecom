/**
 * Central AI model configuration.
 * All Gemini/OpenAI model IDs must come from env via AppConfigService — never hardcode.
 */
export const AI_MODEL_ENV = {
  GEMINI_API_KEY: 'GEMINI_API_KEY',
  GOOGLE_API_KEY: 'GOOGLE_API_KEY',
  /** @deprecated Prefer GEMINI_SMART_MODEL; kept as alias for smart tier. */
  GEMINI_MODEL: 'GEMINI_MODEL',
  GEMINI_FAST_MODEL: 'GEMINI_FAST_MODEL',
  GEMINI_SMART_MODEL: 'GEMINI_SMART_MODEL',
  GEMINI_FALLBACK_MODEL: 'GEMINI_FALLBACK_MODEL',
  OPENAI_API_KEY: 'OPENAI_API_KEY',
  OPENAI_MODEL: 'OPENAI_MODEL',
  AI_DEFAULT_PROVIDER: 'AI_DEFAULT_PROVIDER',
} as const;

/** Defaults only used when env vars are unset. */
export const AI_MODEL_DEFAULTS = {
  /** High-volume content / SEO / bulk (~80–90% of requests) */
  geminiFast: 'gemini-3.5-flash',
  /** Customer-facing chat / gift finder / recommendations (~10–20%) */
  geminiSmart: 'gemini-3.6-flash',
  /** Last-resort when fast/smart return NOT_FOUND */
  geminiFallback: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
} as const;

export type GeminiModelTier = 'fast' | 'smart';

export type GeminiModelConfig = {
  apiKey: string | undefined;
  /** @deprecated alias of smartModel */
  primaryModel: string;
  fastModel: string;
  smartModel: string;
  fallbackModel: string;
  enabled: boolean;
};

export type AiRuntimeConfig = {
  gemini: GeminiModelConfig;
  openai: {
    apiKey: string | undefined;
    model: string;
    enabled: boolean;
  };
  defaultProvider: string;
};
