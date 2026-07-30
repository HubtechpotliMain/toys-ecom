import type { AiProviderCode } from '../gateway/gateway.types';

const OPENAI_MODEL_RE = /^(gpt-|o[0-9]|text-embedding|davinci|chatgpt)/i;
const GEMINI_MODEL_RE = /^(gemini-|models\/gemini)/i;

export function isOpenAiModel(model?: string | null): boolean {
  return Boolean(model && OPENAI_MODEL_RE.test(model.trim()));
}

export function isGeminiModel(model?: string | null): boolean {
  if (!model) return false;
  const m = model.trim();
  return GEMINI_MODEL_RE.test(m) || m.startsWith('models/gemini');
}

/**
 * Prompt versions often hardcode gpt-4o-mini. When the live adapter is Gemini
 * (or OpenAI), remap to a model that provider actually supports.
 */
export function resolveModelForProvider(
  provider: AiProviderCode | string,
  requested: string | undefined,
  defaults: { openai: string; gemini: string },
): string {
  if (provider === 'gemini') {
    if (!requested || isOpenAiModel(requested) || !isGeminiModel(requested)) {
      return defaults.gemini;
    }
    // Google GenAI SDK accepts "gemini-2.5-flash" or "models/gemini-..."
    return requested.replace(/^models\//, '');
  }

  if (provider === 'openai') {
    if (!requested || isGeminiModel(requested) || !isOpenAiModel(requested)) {
      return defaults.openai;
    }
    return requested;
  }

  return requested || defaults.openai;
}
