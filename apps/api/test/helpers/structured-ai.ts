import { vi } from 'vitest';
import { StructuredAiService } from '../../src/modules/ai/structured/structured-ai.service';
import { ClaudeStructuredClient } from '../../src/modules/ai/structured/claude-structured.client';
import type { AiProvider, AiTask } from '../../src/modules/ai/provider-selection/provider-selection.types';

/** OpenAI task config as AppConfigService builds it from the defaults. */
export const OPENAI_TASKS_DEFAULT = {
  tasks: {
    alt_text: { model: 'gpt-6.1-terra', effort: 'low' },
    seo: { model: 'gpt-6.2-sol', effort: 'low' },
    content: { model: 'gpt-6.2-sol', effort: 'medium' },
    longform: { model: 'gpt-6.2-astra', effort: 'medium' },
    default: { model: 'gpt-6.1-terra', effort: 'none' },
  },
  problems: [] as string[],
};

export interface SelectionStubOptions {
  /** The provider resolve() answers with. Default claude. */
  provider?: AiProvider;
  fallbackEnabled?: boolean;
  /** Providers usable() and configured() say yes to. Default: only `provider`. */
  usable?: AiProvider[];
  /** resolve() throws this instead (e.g. AI_PROVIDER_NOT_CONFIGURED). */
  resolveError?: Error;
}

/** A ProviderSelectionService stand-in: no database, a fixed answer. */
export function selectionStub(opts: SelectionStubOptions = {}) {
  const provider = opts.provider ?? 'claude';
  const usable = opts.usable ?? [provider];
  return {
    resolve: vi.fn(async (_task: AiTask) => {
      if (opts.resolveError) throw opts.resolveError;
      return { provider, fallbackEnabled: opts.fallbackEnabled ?? false };
    }),
    selectedFor: vi.fn(async (_task: AiTask) => provider),
    usable: vi.fn((p: AiProvider) => usable.includes(p)),
    configured: vi.fn((p: AiProvider) => usable.includes(p)),
  };
}

export function healthStub() {
  return { recordSuccess: vi.fn(), recordFailure: vi.fn(), open: vi.fn(() => null), lastError: vi.fn(() => null) };
}

/**
 * A real StructuredAiService over a stubbed selection: Claude goes through the
 * real ClaudeStructuredClient (so the engine's Claude params reach the mocked
 * SDK unchanged), OpenAI through whatever client the test passes.
 */
export function structuredAiFor(
  claude: unknown,
  opts: SelectionStubOptions & { openai?: unknown } = {},
) {
  const selection = selectionStub(opts);
  const health = healthStub();
  const service = new StructuredAiService(selection as never, health as never, new ClaudeStructuredClient(claude as never), (opts.openai ?? {}) as never);
  return { service, selection, health };
}
