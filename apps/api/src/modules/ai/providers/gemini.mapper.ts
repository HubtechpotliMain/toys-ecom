import type { AiCompletionInput, AiMessage } from '../gateway/gateway.types';

export type GeminiContent = {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
};

export type GeminiGenerateParams = {
  model: string;
  contents: GeminiContent[];
  config: {
    systemInstruction?: string;
    temperature?: number;
    maxOutputTokens?: number;
    responseMimeType?: string;
  };
};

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

  return {
    model,
    contents: contents.length ? contents : [{ role: 'user', parts: [{ text: '' }] }],
    config: {
      ...(systemInstruction ? { systemInstruction } : {}),
      temperature: input.temperature ?? 0.4,
      ...(input.maxTokens ? { maxOutputTokens: input.maxTokens } : {}),
      ...(input.responseFormat === 'json'
        ? { responseMimeType: 'application/json' }
        : {}),
    },
  };
}
