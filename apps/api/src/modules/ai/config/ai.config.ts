/**
 * Central AI model configuration.
 * All Gemini/OpenAI model IDs must come from env via AppConfigService — never hardcode.
 */
export const AI_MODEL_ENV = {
  GEMINI_API_KEY: 'GEMINI_API_KEY',
  GOOGLE_API_KEY: 'GOOGLE_API_KEY',
  GEMINI_MODEL: 'GEMINI_MODEL',
  GEMINI_FALLBACK_MODEL: 'GEMINI_FALLBACK_MODEL',
  OPENAI_API_KEY: 'OPENAI_API_KEY',
  OPENAI_MODEL: 'OPENAI_MODEL',
  AI_DEFAULT_PROVIDER: 'AI_DEFAULT_PROVIDER',
} as const;

/** Defaults only used when env vars are unset (new Google API users). */
export const AI_MODEL_DEFAULTS = {
  /** Google recommended replacement for deprecated gemini-2.5-flash */
  geminiPrimary: 'gemini-3.6-flash',
  /** Lightweight fallback when primary returns NOT_FOUND */
  geminiFallback: 'gemini-3.5-flash-lite',
  openai: 'gpt-4o-mini',
} as const;

export type GeminiModelConfig = {
  apiKey: string | undefined;
  primaryModel: string;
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
