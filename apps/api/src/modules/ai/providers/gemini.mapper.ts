import type { AiCompletionInput, AiMessage } from '../gateway/gateway.types';

export type GeminiPart = { text: string } | { inlineData: { mimeType: string; data: string } };

export type GeminiContent = {
  role: 'user' | 'model';
  parts: GeminiPart[];
};

export type GeminiGenerateParams = {
  model: string;
  contents: GeminiContent[];
  config: {
    systemInstruction?: string;
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
    /** Disable / cap thinking so maxOutputTokens is not eaten by thoughts. */
    thinkingConfig?: { thinkingBudget: number };
  };
};

/** JSON SEO/meta answers are short; thinking models still need headroom. */
export const GEMINI_JSON_MAX_OUTPUT_FLOOR = 2048;

export function mapMessagesToGemini(messages: AiMessage[]): {
  systemInstruction?: string;
  contents: GeminiContent[];
} {
  const systemParts = messages
    .filter((m) => m.role === 'system')
    .map((m) => m.content.trim())
    .filter(Boolean);

  const contents: GeminiContent[] = [];

  for (const message of messages) {
    if (message.role === 'system') continue;

    const role = message.role === 'assistant' ? 'model' : 'user';
    const text = message.content.trim();
    if (!text) continue;

    const last = contents[contents.length - 1];
    if (last && last.role === role) {
      last.parts.push({ text });
      continue;
    }

    contents.push({ role, parts: [{ text }] });
  }

  return {
    systemInstruction: systemParts.length ? systemParts.join('\n\n') : undefined,
    contents,
  };
}

export function buildGeminiGenerateParams(
  input: AiCompletionInput,
  defaultModel: string,
): GeminiGenerateParams {
  // Never send OpenAI model IDs (e.g. gpt-4o-mini) to Gemini generateContent.
  const raw = input.model ?? defaultModel;
  const model = /^(gpt-|o[0-9]|chatgpt)/i.test(raw)
    ? defaultModel
    : raw.replace(/^models\//, '');
  const { systemInstruction, contents } = mapMessagesToGemini(input.messages);
  if (input.images?.length) {
    const lastUser = [...contents].reverse().find((c) => c.role === 'user');
    if (lastUser) {
      for (const img of input.images) {
        lastUser.parts.push({ inlineData: { mimeType: img.mimeType, data: img.data } });
      }
    }
  }
  const wantsJson = input.responseFormat === 'json';
  const requested = input.maxTokens ?? 0;
  const maxOutputTokens = wantsJson
    ? Math.max(requested || GEMINI_JSON_MAX_OUTPUT_FLOOR, GEMINI_JSON_MAX_OUTPUT_FLOOR)
    : requested || undefined;

  return {
    model,
    contents: contents.length ? contents : [{ role: 'user', parts: [{ text: '' }] }],
    config: {
      ...(systemInstruction ? { systemInstruction } : {}),
      temperature: input.temperature ?? 0.4,
      ...(maxOutputTokens ? { maxOutputTokens } : {}),
      ...(wantsJson
        ? {
            responseMimeType: 'application/json',
            // Flash models: turn off thinking so 512/1024 caps don't truncate JSON mid-string.
            thinkingConfig: { thinkingBudget: 0 },
          }
        : {}),
    },
  };
}
