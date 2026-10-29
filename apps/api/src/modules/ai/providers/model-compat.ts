import type { AiProviderCode } from '../gateway/gateway.types';

const OPENAI_MODEL_RE = /^(gpt-|o[0-9]|text-embedding|davinci|chatgpt)/i;
const GEMINI_MODEL_RE = /^(gemini-|models\/gemini)/i;
/** Models Google has retired / blocked for new API users — always remap to env primary. */
const DEPRECATED_GEMINI_RE = /gemini-(1\.5|2\.0|2\.5)(-|$)/i;

export function isOpenAiModel(model?: string | null): boolean {
  return Boolean(model && OPENAI_MODEL_RE.test(model.trim()));
}

/** gpt-3.x / gpt-4.x families: the old seeded defaults, not a deliberate choice. */
export function isLegacyOpenAiModel(model?: string | null): boolean {
  return Boolean(model && /^gpt-(3|4)/i.test(model.trim()));
}

export function isGeminiModel(model?: string | null): boolean {
  if (!model) return false;
  const m = model.trim();
  return GEMINI_MODEL_RE.test(m) || m.startsWith('models/gemini');
}

/**
 * Prompt versions often hardcode gpt-4o-mini or deprecated gemini-2.5-*.
 * When the live adapter is Gemini (or OpenAI), remap to a model that provider supports.
 */
export function resolveModelForProvider(
  provider: AiProviderCode | string,
  requested: string | undefined,
  defaults: { openai: string; gemini: string },
): string {
  if (provider === 'gemini') {
    if (
      !requested ||
      isOpenAiModel(requested) ||
      !isGeminiModel(requested) ||
      DEPRECATED_GEMINI_RE.test(requested)
    ) {
      return defaults.gemini;
    }
    return requested.replace(/^models\//, '');
  }

  if (provider === 'openai') {
    if (!requested || isGeminiModel(requested) || !isOpenAiModel(requested)) {
      return defaults.openai;
    }
    // Every seeded prompt version stores gpt-4o-mini, so it silently overrode OPENAI_MODEL
    // (production logs: 165 gpt-4o-mini calls while OPENAI_MODEL=gpt-6.1-terra). A legacy
    // seed default must not beat the configured model; an explicit newer model on a prompt
    // (e.g. gpt-6-luna for a cheap bulk task) is still honoured.
    if (isLegacyOpenAiModel(requested) && !isLegacyOpenAiModel(defaults.openai)) {
      return defaults.openai;
    }
    return requested;
  }

  return requested || defaults.openai;
}
